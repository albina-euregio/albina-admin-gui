import { fetchJSON } from "../../util/fetchJSON";
import { type FlocObservationCollection, convertFloc } from "./floc.model";

const API = "https://api.atesmaps.org/partners/observations";

export async function* fetchFloc(startDate: Date, endDate: Date, apiKey = process.env.ALBINA_FLOC_API_KEY) {
  if (!apiKey) return;
  const headers = { Accept: "application/json", "x-api-key": apiKey };
  let pageToken: string | null = null;
  do {
    const params = new URLSearchParams({
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      limit: "100",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const page: FlocObservationCollection = await fetchJSON(`${API}?${params}`, { headers });
    for (const feature of page.features) {
      yield convertFloc(feature as Parameters<typeof convertFloc>[0]);
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
}
