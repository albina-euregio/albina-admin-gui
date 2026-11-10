import type { TeamStressLevels } from "app/models/stress-level.model";
import type { UserService } from "app/providers/user-service/user.service";
import { lastValueFrom } from "rxjs";

/** Stress levels of the team of the active region. */
export async function loadStress(
  userService: UserService,
  startDate: string,
  endDate: string,
): Promise<TeamStressLevels> {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T23:59:59.999Z`);
  return lastValueFrom(userService.getTeamStressLevels([start, end]), { defaultValue: {} });
}
