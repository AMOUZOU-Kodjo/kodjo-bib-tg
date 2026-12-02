import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { Navigate, useLocation } from "react-router-dom";
import { Skeleton } from "../components/ui";

export default function ProtectedRoute({ children, requireVerified = true }) {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl animate-pulse py-6" aria-busy="true" aria-label={t("common.loading")}>
        <Skeleton className="h-8 w-52" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (requireVerified && !user.email_verified) return <Navigate to="/verify-email" replace />;
  return children;
}
