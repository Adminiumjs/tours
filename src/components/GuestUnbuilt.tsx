/** What stands on a screen until it is built: its name, and that it is not here yet. */
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { GuestPage } from "./GuestPage.tsx";
import { Empty } from "./ui.tsx";

export function GuestUnbuilt({ title }: { title: MessageKey }) {
  const { t } = useI18n();
  return (
    <GuestPage title={t(title)}>
      <Empty>{t("common.notYet")}</Empty>
    </GuestPage>
  );
}
