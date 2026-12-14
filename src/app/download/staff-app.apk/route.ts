import { apkResponse } from "@/lib/device/apk";

// Staff phone app. Open <site>/download on the phone to install.
export const GET = () => apkResponse("staff");
