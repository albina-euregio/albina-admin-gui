import { ObservationDatabaseConnection } from "../db/database";
import { type GenericObservation } from "../generic-observation";
import { fetchFloc } from "./observations/floc";
import { fetchLawisIncidents } from "./observations/lawis_incident";
import { fetchLawisProfiles } from "./observations/lawis_profile";
import { fetchLolaKronos } from "./observations/lola-kronos";
import { fetchLwdKip } from "./observations/lwdkip";

export async function fetchAndInsert(startDate: Date, endDate: Date) {
  const connection = await ObservationDatabaseConnection.createConnection();
  try {
    const existing = await connection.selectObservations(startDate, endDate);
    for await (const obs of fetchAll(startDate, endDate, existing)) {
      await connection.augmentAndInsertObservation(obs, existing);
    }
  } finally {
    connection.destroy();
  }
}

async function* fetchAll(
  startDate: Date,
  endDate: Date,
  existing: GenericObservation[],
): AsyncGenerator<GenericObservation, void, unknown> {
  try {
    yield* fetchLawisIncidents(startDate, endDate, existing);
  } catch (e) {
    console.warn("Failed to fetch lawis incidents", e);
  }
  try {
    yield* fetchLawisProfiles(startDate, endDate, existing);
  } catch (e) {
    console.warn("Failed to fetch lawis profiles", e);
  }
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
  try {
    yield* fetchFloc(startDate, endDate);
  } catch (e) {
    console.warn("Failed to fetch floc", e);
  }
}
