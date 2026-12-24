/** What stands on a screen until it is built: its name, and that it is not here yet. */
import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { Page } from "../staff/Frame.tsx";
import { Empty } from "./ui.tsx";

export function Unbuilt({ title }: { title: MessageKey }) {
  const { t } = useI18n();
  return (
    <Page title={t(title)}>
      <Empty>{t("common.notYet")}</Empty>
    </Page>
  );
}
