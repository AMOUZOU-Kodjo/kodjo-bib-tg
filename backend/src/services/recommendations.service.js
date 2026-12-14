import { query } from "../config/db.js";
import { buildDeclaredProfile } from "./recommendationProfile.service.js";

const DEFAULT_SIMILAR_LIMIT = 6;
const DEFAULT_FEED_LIMIT = 8;
const MAX_LIMIT = 12;

function clampLimit(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(1, Math.trunc(n)), MAX_LIMIT);
}

const PROFILE_CTE = `
  user_profile AS (
    SELECT
      COALESCE(array_agg(DISTINCT src.category_id) FILTER (WHERE src.category_id IS NOT NULL), ARRAY[]::uuid[]) AS preferred_category_ids,
      COALESCE(array_remove(array_agg(DISTINCT t.tag), NULL), ARRAY[]::text[]) AS preferred_tags,
      COALESCE(array_agg(DISTINCT src.owner_id) FILTER (WHERE src.owner_id IS NOT NULL), ARRAY[]::uuid[]) AS preferred_author_ids
    FROM (
      SELECT document_id FROM downloads WHERE user_id = $USER_ID
      UNION ALL SELECT document_id FROM likes WHERE user_id = $USER_ID
      UNION ALL SELECT document_id FROM favorites WHERE user_id = $USER_ID
    ) seen
    JOIN documents src ON src.id = seen.document_id
    LEFT JOIN LATERAL unnest(COALESCE(src.tags, ARRAY[]::text[])) AS t(tag) ON true
  )`;

const POPULARITY_SCORE = `
  + 1.5 * LN(1 + COALESCE(d.download_count, 0))
  + 1.0 * LN(1 + COALESCE(d.like_count, 0))
  + 0.2 * LN(1 + COALESCE(d.view_count, 0))
  + 0.4 * LN(1 + COALESCE(d.comment_count, 0))`;

const FRESHNESS_SCORE = `
  + 1.5 * EXP(-GREATEST(0, EXTRACT(EPOCH FROM (now() - d.created_at)) / 86400.0) / 120.0)`;

const DOCUMENT_COLUMNS = `
  d.id, d.title, d.description, d.category_id,
  COALESCE(c.name, d.category) AS category,
  c.slug AS category_slug,
  p.name AS parent_category,
  d.tags, d.visibility, d.original_filename, d.mime_type, d.price,
  d.cloudinary_public_id, d.preview_public_id, d.size_bytes,
  d.view_count, d.download_count, d.like_count, d.comment_count,
  d.created_at, d.featured_until,
  u.display_name AS author_name, u.id AS owner_id,
  EXISTS (SELECT 1 FROM seller_profiles sp WHERE sp.user_id = u.id AND sp.verified_badge) AS author_verified`;

async function loadDeclaredProfile(userId) {
  const { rows } = await query(
    `SELECT profile_type, education_level, field_of_study, institution, interests, learning_goal
     FROM users WHERE id = $1`,
    [userId]
  );
  return buildDeclaredProfile(rows[0] || null);
}

/**
 * Ajoute au tableau de paramètres les valeurs du profil déclaré et renvoie
 * l'expression SQL de score correspondante. Sans profil, le score est neutre.
 */
function appendDeclaredScore(params, declared) {
  if (!declared?.hasProfile) return "+ 0::float";
  params.push(declared.categories, declared.interests, declared.profileText);
  const categoryIndex = params.length - 2;
  const tagIndex = params.length - 1;
  const textIndex = params.length;
  return `
    + CASE WHEN COALESCE(c.name, d.category) = ANY($${categoryIndex}::text[]) THEN 3.0 ELSE 0.0 END
    + 1.5 * COALESCE((
        SELECT COUNT(*)::int
        FROM unnest(COALESCE(d.tags, ARRAY[]::text[])) AS dt(tag)
        WHERE lower(dt.tag) = ANY($${tagIndex}::text[])
      ), 0)
    + 6.0 * ts_rank_cd(COALESCE(d.search_vector, ''::tsvector), plainto_tsquery('french', $${textIndex}))`;
}

/**
 * Recommande des documents publics proches d'un document source.
 *
 * Score additif, calculé en SQL :
 *  - contenu : même catégorie (+6), tags partagés (+2 chacun), similarité
 *    titre/description via tsvector (+8 × ts_rank), même auteur (+1) ;
 *  - qualité : téléchargements, likes, vues, commentaires (logarithmes) ;
 *  - fraîcheur : bonus décroissant sur ~4 mois ;
 *  - personnalisation si connecté : affinité avec les catégories, tags et auteurs
 *    des documents déjà téléchargés, aimés ou mis en favori, et légère pénalité
 *    pour un document déjà téléchargé.
 */
export async function getRecommendedDocuments({ documentId, userId = null, limit = DEFAULT_SIMILAR_LIMIT }) {
  const lim = clampLimit(limit, DEFAULT_SIMILAR_LIMIT);
  const params = [documentId, lim];

  let userCte = `
    user_profile AS (
      SELECT ARRAY[]::uuid[] AS preferred_category_ids,
             ARRAY[]::text[] AS preferred_tags,
             ARRAY[]::uuid[] AS preferred_author_ids
    )`;
  let userJoins = "";
  let userSelect = "false AS liked_by_me,";
  let userScore = "+ 0::float";
  let declaredScore = "+ 0::float";
  let downloadedSelect = "false AS already_downloaded,";

  if (userId) {
    params.push(userId);
    const uid = params.length;
    userCte = PROFILE_CTE.replaceAll("$USER_ID", `$${uid}`);
    userJoins = `
      LEFT JOIN downloads my_dl ON my_dl.document_id = d.id AND my_dl.user_id = $${uid}
      LEFT JOIN favorites my_fav ON my_fav.document_id = d.id AND my_fav.user_id = $${uid}`;
    userSelect = `EXISTS (SELECT 1 FROM likes l WHERE l.user_id = $${uid} AND l.document_id = d.id) AS liked_by_me,`;
    downloadedSelect = "(my_dl.user_id IS NOT NULL) AS already_downloaded,";
    userScore = `
      + CASE WHEN d.category_id IS NOT NULL AND d.category_id = ANY(up.preferred_category_ids) THEN 2.0 ELSE 0.0 END
      + 0.5 * COALESCE((
          SELECT COUNT(*)::int
          FROM unnest(COALESCE(d.tags, ARRAY[]::text[])) AS dt(tag)
          WHERE dt.tag = ANY(up.preferred_tags)
        ), 0)
      + CASE WHEN d.owner_id = ANY(up.preferred_author_ids) THEN 1.5 ELSE 0.0 END
      + CASE WHEN my_fav.user_id IS NOT NULL THEN -0.5 ELSE 0.0 END
      + CASE WHEN my_dl.user_id IS NOT NULL THEN -1.5 ELSE 0.0 END`;
    declaredScore = appendDeclaredScore(params, await loadDeclaredProfile(userId));
  }

  const sql = `
    WITH source AS (
      SELECT
        d.id,
        d.owner_id,
        d.category_id,
        d.category,
        COALESCE(d.tags, ARRAY[]::text[]) AS tags,
        d.search_vector,
        plainto_tsquery('french', COALESCE(d.title, '') || ' ' || COALESCE(d.description, '')) AS text_query
      FROM documents d
      WHERE d.id = $1 AND d.deleted_at IS NULL
    ),
    ${userCte}
    SELECT
      ${DOCUMENT_COLUMNS},
      ${userSelect}
      ${downloadedSelect}
      (
        CASE
          WHEN d.category_id IS NOT NULL AND s.category_id IS NOT NULL AND d.category_id = s.category_id THEN 6.0
          WHEN d.category IS NOT NULL AND s.category IS NOT NULL AND d.category = s.category THEN 4.0
          ELSE 0.0
        END
        + 2.0 * COALESCE((
            SELECT COUNT(*)::int
            FROM unnest(COALESCE(d.tags, ARRAY[]::text[])) AS dt(tag)
            WHERE dt.tag = ANY(s.tags)
          ), 0)
        + 8.0 * ts_rank_cd(COALESCE(d.search_vector, ''::tsvector), s.text_query)
        + CASE WHEN d.owner_id = s.owner_id THEN 1.0 ELSE 0.0 END
        ${POPULARITY_SCORE}
        ${FRESHNESS_SCORE}
        ${userScore}
        ${declaredScore}
      )::float AS recommendation_score
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    LEFT JOIN categories c ON c.id = d.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    CROSS JOIN source s
    LEFT JOIN user_profile up ON true
    ${userJoins}
    WHERE d.id <> s.id
      AND d.visibility = 'public'
      AND d.deleted_at IS NULL
      AND (
        d.category_id = s.category_id
        OR d.category = s.category
        OR COALESCE(d.tags, ARRAY[]::text[]) && s.tags
        OR d.owner_id = s.owner_id
        OR d.download_count > 0
        OR d.like_count > 0
        OR d.created_at > now() - interval '180 days'
      )
    ORDER BY recommendation_score DESC, d.download_count DESC, d.created_at DESC
    LIMIT $2
  `;

  let rows;
  try {
    ({ rows } = await query(sql, params));
  } catch (err) {
    if (process.env.SQL_DEBUG) console.error(sql);
    throw err;
  }
  return rows.map(({ recommendation_score, ...row }) => ({
    ...row,
    recommendationScore: Number(Number(recommendation_score).toFixed(4))
  }));
}

/**
 * Flux « recommandé pour vous » (page d'accueil).
 *
 * - Connecté : affinité avec l'historique (catégories, tags, auteurs suivis ou
 *   déjà consultés), popularité et fraîcheur ; les documents déjà téléchargés
 *   et les documents de l'utilisateur sont écartés.
 * - Visiteur : classement par popularité, fraîcheur et mise en avant.
 */
export async function getPersonalizedRecommendations({ userId = null, limit = DEFAULT_FEED_LIMIT }) {
  const lim = clampLimit(limit, DEFAULT_FEED_LIMIT);
  const params = [lim];

  let userCte = `
    user_profile AS (
      SELECT ARRAY[]::uuid[] AS preferred_category_ids,
             ARRAY[]::text[] AS preferred_tags,
             ARRAY[]::uuid[] AS preferred_author_ids
    )`;
  let userJoins = "";
  let userSelect = "false AS liked_by_me,";
  let userFilters = "";
  let userScore = "";
  let declaredScore = "+ 0::float";

  if (userId) {
    params.push(userId);
    const uid = params.length;
    userCte = PROFILE_CTE.replaceAll("$USER_ID", `$${uid}`);
    userJoins = `
      LEFT JOIN downloads my_dl ON my_dl.document_id = d.id AND my_dl.user_id = $${uid}
      LEFT JOIN favorites my_fav ON my_fav.document_id = d.id AND my_fav.user_id = $${uid}`;
    userSelect = `EXISTS (SELECT 1 FROM likes l WHERE l.user_id = $${uid} AND l.document_id = d.id) AS liked_by_me,`;
    userFilters = `
      AND d.owner_id <> $${uid}
      AND my_dl.user_id IS NULL`;
    userScore = `
      + CASE WHEN d.category_id IS NOT NULL AND d.category_id = ANY(up.preferred_category_ids) THEN 3.0 ELSE 0.0 END
      + 0.8 * COALESCE((
          SELECT COUNT(*)::int
          FROM unnest(COALESCE(d.tags, ARRAY[]::text[])) AS dt(tag)
          WHERE dt.tag = ANY(up.preferred_tags)
        ), 0)
      + CASE WHEN d.owner_id = ANY(up.preferred_author_ids) THEN 2.5 ELSE 0.0 END
      + CASE WHEN my_fav.user_id IS NOT NULL THEN 0.5 ELSE 0.0 END`;
    declaredScore = appendDeclaredScore(params, await loadDeclaredProfile(userId));
  }

  const sql = `
    WITH ${userCte}
    SELECT
      ${DOCUMENT_COLUMNS},
      ${userSelect}
      (false) AS already_downloaded,
      (
        ${POPULARITY_SCORE}
        ${FRESHNESS_SCORE}
        + CASE WHEN d.featured_until IS NOT NULL AND d.featured_until > now() THEN 1.5 ELSE 0.0 END
        ${userScore}
        ${declaredScore}
      )::float AS recommendation_score
    FROM documents d
    JOIN users u ON u.id = d.owner_id
    LEFT JOIN categories c ON c.id = d.category_id
    LEFT JOIN categories p ON p.id = c.parent_id
    LEFT JOIN user_profile up ON true
    ${userJoins}
    WHERE d.visibility = 'public'
      AND d.deleted_at IS NULL
    ${userFilters}
    ORDER BY recommendation_score DESC, d.created_at DESC
    LIMIT $1
  `;

  const { rows } = await query(sql, params);
  return rows.map(({ recommendation_score, ...row }) => ({
    ...row,
    recommendationScore: Number(Number(recommendation_score).toFixed(4))
  }));
}
