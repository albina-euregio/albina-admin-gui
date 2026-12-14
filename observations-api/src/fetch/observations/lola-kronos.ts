import { fetchJSON } from "../../util/fetchJSON";
import { type LolaKronosApi, convertLoLaKronos } from "./lola-kronos.model";

const API = "https://www.lola-kronos.info/api/dataexport/dataFromToken/";
const WEB = "https://www.lola-kronos.info/";

export async function* fetchLolaKronos(
  startDate: Date,
  endDate: Date,
  Authorization = process.env.ALBINA_LOLA_KRONOS_API_TOKEN,
) {
  // query until the end of the day of endDate, otherwise observations from today are missing
  endDate = new Date(endDate);
  endDate.setHours(23, 59, 59, 999);
  const url = `${API}${formatDate(startDate)}/${formatDate(endDate)}`;
  const headers = { Authorization };
  const json: LolaKronosApi = await fetchJSON(url, { headers });

  for (let obs of convertLoLaKronos(json, WEB)) {
    yield obs;
  }
}

function formatDate(d: Date) {
  return encodeURIComponent(d.toISOString().replace(/\.\d\d\dZ/, "+00:00"));
}
