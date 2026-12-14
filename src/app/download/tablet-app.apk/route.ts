import { apkResponse } from "@/lib/device/apk";

// Kiosk tablet app (front desk, client kiosk, queue display). Open <site>/download on the tablet to install.
export const GET = () => apkResponse("tablet");
