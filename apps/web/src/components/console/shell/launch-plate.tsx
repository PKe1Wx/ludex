import { ArtPlate } from "@/components/art/cover";
import { t } from "@/lib/i18n";
import type { LaunchTarget } from "../core/context";
import { Spinner } from "../ui/controls";
import { FocusScope } from "../ui/scope";

/** Past this the plate stops pretending and says the launch is slow. */
export const LAUNCH_CEILING_MS = 8_000;
/** A launch that resolves instantly must not blink the plate away. */
export const LAUNCH_MIN_HOLD_MS = 900;
/** How long a failure stays on screen before it dismisses itself. */
export const LAUNCH_FAIL_HOLD_MS = 6_000;

export type LaunchStatus = "launching" | "slow" | "failed";

export interface LaunchState {
  game: LaunchTarget;
  status: LaunchStatus;
  detail: string | null;
}

/** Only a launch that has given up can be dismissed with B. */
export function launchCanDismiss(status: LaunchStatus): boolean {
  return status !== "launching";
}

export function launchHeadline(status: LaunchStatus, title: string): string {
  if (status === "failed") return t("{title} did not start", { title });
  if (status === "slow") return t("Still starting {title}…", { title });
  return t("Starting {title}", { title });
}

/**
 * The launch handoff: the game's key art takes the whole screen the instant A
 * is pressed, so the player sees the press land before the game's own window
 * appears. It owns the pad while it is up; nothing underneath can be pressed
 * twice.
 */
export function LaunchPlate({ state, onDismiss }: { state: LaunchState; onDismiss: () => void }) {
  const { game, status, detail } = state;
  const dismissable = launchCanDismiss(status);
  return (
    <FocusScope
      id="launch"
      className="cx-launch"
      role="alert"
      onBack={dismissable ? onDismiss : null}
      backLabel={t("Dismiss")}
      confirmLabel={null}
    >
      <div className="cx-launch-art" aria-hidden="true">
        <ArtPlate title={game.title} artUrl={game.backgroundUrl ?? game.coverUrl ?? null} fallbackUrls={[game.coverUrl]} className="cx-launch-plate" />
      </div>
      <div className="cx-launch-scrim" aria-hidden="true" />
      <div className="cx-launch-copy" data-status={status} data-testid="launch-plate">
        <div className="cx-launch-cover" aria-hidden="true">
          <ArtPlate title={game.title} artUrl={game.coverUrl ?? null} fallbackUrls={[game.backgroundUrl]} className="cx-launch-plate" />
        </div>
        <div>
          <h1 className="cx-launch-title">{launchHeadline(status, game.title)}</h1>
          {status === "failed" && detail && <p className="cx-launch-detail">{detail}</p>}
          {status === "slow" && <p className="cx-launch-detail">{t("The game is taking longer than usual to open.")}</p>}
          {status === "launching" && <Spinner label={t("Starting")} />}
        </div>
      </div>
    </FocusScope>
  );
}
