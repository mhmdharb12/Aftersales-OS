import { TapToOpen } from "./TapToOpen";

export const metadata = { title: "Tap a tag" };

/** Tap an RFID/NFC tag (phone NFC or USB reader) to open its job. */
export default function TapPage() {
  return <TapToOpen />;
}
