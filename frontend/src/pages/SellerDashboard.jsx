import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getSellerDashboard, requestSellerPayout } from "../api/sellers";
import { useTranslation } from "react-i18next";
import { Wallet, Download, Coins } from "lucide-react";
import { Button, Input } from "../components/ui";
import { toast } from "react-hot-toast";

export default function SellerDashboard() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [requesting, setRequesting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getSellerDashboard();
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("common.error"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const requestPayout = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(t("common.invalidAmount") || "Montant invalide");
      return;
    }
    setRequesting(true);
    try {
      await requestSellerPayout({ amount: value });
      toast.success("Demande de retrait envoyée");
      setAmount("");
      await load();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || t("common.error"));
    } finally {
      setRequesting(false);
    }
  };

  if (loading) return <div className="p-8 text-center">{t("common.loading")}</div>;
  if (!data) return <div className="p-8 text-center">{t("common.error")}</div>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <h1 className="text-2xl font-bold">Tableau de bord vendeur</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500"><Wallet className="h-4 w-4" /> Solde disponible</div>
          <div className="mt-2 text-2xl font-bold">{Number(data.balance || 0).toLocaleString("fr-FR")} FCFA</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500"><Download className="h-4 w-4" /> Ventes</div>
          <div className="mt-2 text-2xl font-bold">{data.sales?.length || 0}</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500"><Coins className="h-4 w-4" /> Retraits</div>
          <div className="mt-2 text-2xl font-bold">{data.payouts?.length || 0}</div>
        </div>
      </div>

      <div className="rounded-xl border p-4 space-y-3">
        <h2 className="text-lg font-semibold">Demander un retrait</h2>
        <div className="flex gap-2">
          <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Montant en FCFA" inputMode="numeric" />
          <Button onClick={requestPayout} disabled={requesting}>{requesting ? "Envoi..." : "Demander"}</Button>
        </div>
      </div>

      <div className="rounded-xl border p-4">
        <h2 className="text-lg font-semibold mb-3">Ventes récentes</h2>
        <div className="space-y-2 text-sm">
          {(data.sales || []).map((sale) => (
            <div key={sale.id} className="flex justify-between border-b pb-2">
              <span>{sale.title}</span>
              <span>{Number(sale.seller_share_xof).toLocaleString("fr-FR")} FCFA</span>
            </div>
          ))}
          {(!data.sales || data.sales.length === 0) && <p className="text-gray-500">Aucune vente pour le moment.</p>}
        </div>
      </div>

      <div className="rounded-xl border p-4">
        <h2 className="text-lg font-semibold mb-3">Retraits</h2>
        <div className="space-y-2 text-sm">
          {(data.payouts || []).map((payout) => (
            <div key={payout.id} className="flex justify-between border-b pb-2">
              <span>{Number(payout.amount).toLocaleString("fr-FR")} FCFA</span>
              <span>{payout.status}</span>
            </div>
          ))}
          {(!data.payouts || data.payouts.length === 0) && <p className="text-gray-500">Aucun retrait pour le moment.</p>}
        </div>
      </div>
    </div>
  );
}
