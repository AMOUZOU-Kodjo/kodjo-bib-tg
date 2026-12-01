import client from "./client";

export const getSellerDashboard = () => client.get("/sellers/me/dashboard");
export const applySeller = (data) => client.post("/sellers/apply", data);
export const requestSellerPayout = (data) => client.post("/sellers/me/payouts", data);