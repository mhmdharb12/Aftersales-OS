import { DeviceSetup } from "./DeviceSetup";

export const metadata = { title: "Set up this tablet" };

/** Start page of the kiosk tablet app: each tablet is set once to the screen it shows all day. */
export default function Page() {
  return <DeviceSetup />;
}
