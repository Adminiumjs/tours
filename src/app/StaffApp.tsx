/** The staff side: the frame and the screen on show. A screen a person's role does not open sends them to their first one. */
import { Suspense, useEffect } from "react";

import "../i18n/forStaff.ts";
import { Loading } from "../components/States.tsx";
import { Empty } from "../components/ui.tsx";
import { Run, useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { Frame, Page } from "../staff/Frame.tsx";
import { firstOf, mayOpen } from "../staff/nav.ts";
import { isShutOut } from "../staff/roles.ts";
import { goStaff, staff, useStaff } from "../staff/state.ts";
import type { StaffView } from "../surface-nav.ts";
import { Caught } from "./Caught.tsx";
import { STAFF_SCREENS } from "./staffScreens.ts";

/** Pages whose parts are one form: what is typed stays while somebody goes from one part to another. */
const ONE_FORM: readonly StaffView[] = ["settings"];

export function StaffApp() {
  const { t } = useI18n();
  const { port, view, rest, toast } = useStaff((s) => s);
  const me = port?.me() ?? null;
  const allowed = me !== null && mayOpen(me, view);
  const first = me === null ? undefined : firstOf(me.roles);
  useEffect(() => {
    if (!allowed && first !== undefined && first !== view) goStaff(first);
  }, [allowed, first, view]);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => staff.set({ toast: null }), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  if (port === null || me === null) return null;
  const Screen = STAFF_SCREENS[view];
  return (
    <FormatProvider zone={port.zone()} currency={port.currency()}>
      <Frame me={me}>
        {isShutOut(me) ? (
          // Adminium answers nothing until it is set up: the frame says so and leads there, and no page complains beside it.
          <Page title={t("app.name")}>{null}</Page>
        ) : allowed ? (
          <Caught side="staff" at={`${view}/${rest ?? ""}`} page={(said) => <Page title={t("app.name")}>{said}</Page>}>
            <Suspense fallback={<Loading />}>
              <Screen key={ONE_FORM.includes(view) ? view : `${view}/${rest ?? ""}`} port={port} rest={rest} />
            </Suspense>
          </Caught>
        ) : me.roles.length === 0 ? (
          <Page title={t("app.name")}>
            <Empty>
              <Run><b>{t("staff.noRole")}</b>{t("staff.noRoleSub")}</Run>
            </Empty>
          </Page>
        ) : null}
        <div role="status" aria-live="polite">
          {toast !== null ? <div className="toast">{toast}</div> : null}
        </div>
      </Frame>
    </FormatProvider>
  );
}
