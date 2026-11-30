import { ObservationDatabaseConnection } from "../db/database";
import { type GenericObservation } from "../generic-observation";
import { fetchLolaKronos } from "./observations/lola-kronos";
import { fetchLwdKip } from "./observations/lwdkip";

export async function fetchAndInsert(startDate: Date, endDate: Date) {
  const connection = await ObservationDatabaseConnection.createConnection();
  try {
    const existing = await connection.selectObservations(startDate, endDate);
    for await (const obs of fetchAll(startDate, endDate)) {
      await connection.augmentAndInsertObservation(obs, existing);
    }
  } finally {
    connection.destroy();
  }
}

async function* fetchAll(startDate: Date, endDate: Date): AsyncGenerator<GenericObservation, void, unknown> {
  try {
    yield* fetchLolaKronos(startDate, endDate);
  } catch (e) {
    console.warn("Failed to fetch lola-kronos", e);
  }
  try {
    yield* fetchLwdKip(startDate, endDate);
  } catch (e) {
    console.warn("Failed to fetch lwdkip", e);
  }
}
