import {
  LayoutDashboard,
  FileText,
  Bookmark,
  Download,
  ShoppingBag,
  Bell,
  Settings2,
  Coins,
  Trash2,
  Store,
  Upload,
  Shield,
  Tag,
  Mail
} from "lucide-react";

// Source de vérité unique de la navigation de l'espace personnel.
// Réutilisée par la page profil (qui gère ses onglets) et par les autres
// pages de l'espace (téléchargements, crédits, notifications…).
export function buildWorkspaceGroups(t, { salesEnabled = false, isAdmin = false, emailVerified = true, badges = {} } = {}) {
  const activity = [
    { id: "overview", href: "/profile", label: t("profile.tabOverview"), icon: LayoutDashboard },
    { id: "documents", href: "/profile?tab=documents", label: t("profile.myDocs"), icon: FileText, badge: badges.documents },
    { id: "favorites", href: "/profile?tab=favorites", label: t("profile.readingList"), icon: Bookmark, badge: badges.favorites },
    { id: "downloads", href: "/downloads", label: t("profile.quickDownloads"), icon: Download },
    ...(salesEnabled ? [{ id: "purchases", href: "/mes-achats", label: t("profile.quickPurchases"), icon: ShoppingBag }] : []),
    { id: "notifications", href: "/notifications", label: t("profile.notifications"), icon: Bell }
  ];

  const account = [
    ...(emailVerified ? [] : [{ id: "verify", href: "/verify-email", label: t("nav.verifyEmail"), icon: Mail }]),
    { id: "settings", href: "/profile?tab=settings", label: t("profile.accountSettings"), icon: Settings2 },
    { id: "credits", href: "/credits", label: t("profile.credits"), icon: Coins, badge: badges.credits },
    { id: "danger", href: "/profile?tab=danger", label: t("profile.dangerZone"), icon: Trash2 }
  ];

  const tools = [
    { id: "upload", href: "/upload", label: t("nav.upload"), icon: Upload },
    ...(salesEnabled
      ? [
          { id: "sell", href: "/vendre", label: t("nav.sell"), icon: Tag },
          { id: "seller", href: "/vendeur", label: t("profile.sellerCardTitle"), icon: Store }
        ]
      : []),
    ...(isAdmin ? [{ id: "admin", href: "/admin", label: t("nav.admin"), icon: Shield }] : [])
  ];

  return [
    { title: t("profile.groupActivity"), items: activity },
    { title: t("profile.groupAccount"), items: account },
    { title: t("profile.groupTools"), items: tools }
  ];
}
