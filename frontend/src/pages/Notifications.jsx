import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { Bell, CheckCheck, FileText, MessageCircle, UserPlus, Flag, Inbox, ChevronRight, Paperclip, ShoppingBag, Wallet, Settings2 } from "lucide-react";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "../api/notifications";
import { formatDate } from "../utils/format";
import { Skeleton, EmptyState, Pagination } from "../components/ui";
import useSeo from "../hooks/useSeo";
import { useLiveVersion } from "../context/LiveUpdatesContext";

const TYPE_ICONS = {
  new_document: FileText,
  new_comment: MessageCircle,
  new_follower: UserPlus,
  report_update: Flag,
  document_purchase: ShoppingBag,
  document_sale: ShoppingBag,
  payout_update: Wallet
};

const PAGE_SIZE = 20;

export default function Notifications() {
  const { t } = useTranslation();
  const [notifications, setNotifications] = useState([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const liveVersion = useLiveVersion("notifications");

  useSeo({
    title: t("notifications.title"),
    description: t("notifications.seoDesc"),
    noIndex: true
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    getNotifications({ page, limit: PAGE_SIZE })
      .then((res) => {
        if (!active) return;
        setNotifications(res.data.notifications || []);
        setTotal(res.data.total || 0);
        setUnread(res.data.unread || 0);
      })
      .catch(() => {
        if (active) toast.error(t("notifications.loadError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, t, liveVersion]);

  const openNotification = async (notification) => {
    if (!notification.read_at) {
      setNotifications((list) => list.map((item) => (item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item)));
      setUnread((value) => Math.max(0, value - 1));
      markNotificationRead(notification.id).catch(() => {});
    }
  };

  const readAll = async () => {
    try {
      await markAllNotificationsRead();
      setUnread(0);
      setNotifications((list) => list.map((item) => ({ ...item, read_at: item.read_at || new Date().toISOString() })));
    } catch {
      toast.error(t("notifications.markError"));
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-4 flex flex-col gap-2 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">
            <Bell className="h-5 w-5 text-teal-700 sm:h-6 sm:w-6 dark:text-teal-300" />
            {t("notifications.title")}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {unread > 0 ? t("notifications.unread", { count: unread }) : t("notifications.allRead")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/profile?tab=settings"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
          >
            <Settings2 className="h-4 w-4" />
            {t("notifications.preferences")}
          </Link>
          {unread > 0 && (
            <button
              onClick={readAll}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              <CheckCheck className="h-4 w-4" />
              {t("notifications.markAll")}
            </button>
          )}
        </div>
      </header>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="flex items-start gap-3 rounded-2xl border border-slate-100 p-4 dark:border-slate-700">
              <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState message={t("notifications.empty")} icon={Inbox} />
      ) : (
        <div className="space-y-2">
          {notifications.map((notification) => {
            const Icon = TYPE_ICONS[notification.type] || Bell;
            const content = (
              <div className={`flex items-start gap-3 rounded-2xl border p-4 transition-colors ${notification.read_at ? "border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800" : "border-teal-100 dark:border-teal-900 bg-teal-50/50 dark:bg-teal-950/40"}`}>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${notification.read_at ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400" : "bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300"}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{notification.title}</p>
                    {!notification.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal-600" />}
                  </div>
                  {notification.message && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{notification.message}</p>}
                  {notification.attachments?.length > 0 && (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Paperclip className="h-3.5 w-3.5" />
                      {t("notifications.attachmentsCount", { count: notification.attachments.length })}
                    </span>
                  )}
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDate(notification.created_at)}</p>
                </div>
                {notification.link && <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />}
              </div>
            );

            return (
              <Link
                key={notification.id}
                to={`/notifications/${notification.id}`}
                onClick={() => openNotification(notification)}
                className="block hover:opacity-90"
              >
                {content}
              </Link>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6">
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
