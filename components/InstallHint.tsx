import { isIos, isStandalone } from "../lib/pwa";
import { Card, T } from "./ui";

export function InstallHint() {
  if (isStandalone()) return null;
  return (
    <Card>
      <T weight="700">Put Pullbook on your Home Screen</T>
      <T size="sm" muted>
        {isIos()
          ? 'In Safari, tap the Share button, then "Add to Home Screen". It opens full-screen like a normal app and keeps your collection safer.'
          : 'Open your browser menu and choose "Install app" or "Add to Home screen".'}
      </T>
    </Card>
  );
}
