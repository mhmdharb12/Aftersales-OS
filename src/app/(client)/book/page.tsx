import { ScreenPlaceholder } from "@/components/shell/ScreenPlaceholder";

export const metadata = { title: "Book a visit" };

export default async function Page() {
  return <ScreenPlaceholder title="Book a visit" purpose="Branch, service type, brand and product, time slot; home visit request form. Verify by WhatsApp OTP, then token TS001 arrives as a QR code." scenes="1, 17" />;
}
