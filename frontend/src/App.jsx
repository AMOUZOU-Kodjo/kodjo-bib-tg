import { lazy, Suspense, useEffect, useState } from "react";
import { Routes, Route, useLocation, useNavigationType } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Layout from "./components/layout/Layout";
import CookieConsent from "./components/ui/CookieConsent";
import AnalyticsTracker from "./components/AnalyticsTracker";
import ProtectedRoute from "./routes/ProtectedRoute";
import AdminRoute from "./routes/AdminRoute";
import { SALES_ENABLED } from "./config/features";

const Home = lazy(() => import("./pages/Home"));
const News = lazy(() => import("./pages/News"));
const NewsArticle = lazy(() => import("./pages/NewsArticle"));
const UserArticle = lazy(() => import("./pages/UserArticle"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Documents = lazy(() => import("./pages/Documents"));
const DocumentDetail = lazy(() => import("./pages/DocumentDetail"));
const Author = lazy(() => import("./pages/Author"));
const SharedDocument = lazy(() => import("./pages/SharedDocument"));
const Upload = lazy(() => import("./pages/Upload"));
const SellerDashboard = lazy(() => import("./pages/SellerDashboard"));
const Profile = lazy(() => import("./pages/Profile"));
const BuyCredits = lazy(() => import("./pages/BuyCredits"));
const Favorites = lazy(() => import("./pages/Favorites"));
const MyDownloads = lazy(() => import("./pages/MyDownloads"));
const MyPurchases = lazy(() => import("./pages/MyPurchases"));
const Notifications = lazy(() => import("./pages/Notifications"));
const NotificationDetail = lazy(() => import("./pages/NotificationDetail"));
const Contact = lazy(() => import("./pages/Contact"));
const About = lazy(() => import("./pages/About"));
const Offers = lazy(() => import("./pages/Offers"));
const MentionsLegales = lazy(() => import("./pages/MentionsLegales"));
const Confidentialite = lazy(() => import("./pages/Confidentialite"));
const CGU = lazy(() => import("./pages/CGU"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));

function PageFallback() {
  const { t } = useTranslation();
  return (
    <div className="animate-pulse" aria-busy="true" aria-label={t("common.loading")}>
      <div className="h-8 w-56 max-w-full rounded-lg bg-slate-200 dark:bg-slate-700" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mt-6 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="h-56 rounded-2xl bg-slate-100 dark:bg-slate-800 md:h-72" />
        ))}
      </div>
    </div>
  );
}

/*
 * Le squelette de chargement n'est affiché qu'après un court délai. Sur une
 * connexion rapide, le morceau de route arrive avant : aucun squelette n'est
 * peint, donc aucun décalage de mise en page (CLS) quand le contenu le
 * remplace. Sur une connexion lente, le squelette apparaît pour rassurer.
 */
function DelayedFallback() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 700);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <PageFallback /> : null;
}

export default function App() {
  const location = useLocation();
  const navigationType = useNavigationType();

  // Retour en haut sur navigation, mais on laisse le navigateur restaurer au retour arrière
  useEffect(() => {
    if (navigationType === "POP") return;
    window.scrollTo(0, 0);
  }, [location.key, location.pathname, navigationType]);

  return (
    <>
      <Layout>
      <Suspense fallback={<DelayedFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/actualites" element={<News />} />
          <Route path="/actualites/article" element={<NewsArticle />} />
            <Route path="/actualites/article-utilisateur" element={<UserArticle />} />
          <Route path="/documents" element={<Documents />} />
          {SALES_ENABLED && <Route path="/en-vente" element={<Documents forSale />} />}
          <Route path="/documents/:id" element={<DocumentDetail />} />
          <Route path="/authors/:id" element={<Author />} />
          <Route path="/share/:token" element={<SharedDocument />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/upload" element={<ProtectedRoute requireVerified={false}><Upload /></ProtectedRoute>} />
            {SALES_ENABLED && <Route path="/vendre" element={<ProtectedRoute requireVerified={false}><Upload selling /></ProtectedRoute>} />}
            {SALES_ENABLED && <Route path="/vendeur" element={<ProtectedRoute requireVerified={false}><SellerDashboard /></ProtectedRoute>} />}
          <Route path="/profile" element={<ProtectedRoute requireVerified={false}><Profile /></ProtectedRoute>} />
          <Route path="/credits" element={<ProtectedRoute requireVerified={false}><BuyCredits /></ProtectedRoute>} />
          <Route path="/favorites" element={<ProtectedRoute requireVerified={false}><Favorites /></ProtectedRoute>} />
          <Route path="/downloads" element={<ProtectedRoute requireVerified={false}><MyDownloads /></ProtectedRoute>} />
          {SALES_ENABLED && <Route path="/mes-achats" element={<ProtectedRoute requireVerified={false}><MyPurchases /></ProtectedRoute>} />}
          <Route path="/notifications" element={<ProtectedRoute requireVerified={false}><Notifications /></ProtectedRoute>} />
          <Route path="/notifications/:id" element={<ProtectedRoute requireVerified={false}><NotificationDetail /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/a-propos" element={<About />} />
          <Route path="/offres" element={<Offers />} />
          <Route path="/mentions-legales" element={<MentionsLegales />} />
          <Route path="/confidentialite" element={<Confidentialite />} />
          <Route path="/cgu" element={<CGU />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </Layout>
      <CookieConsent />
      <AnalyticsTracker />
    </>
  );
}
