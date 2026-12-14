import { z } from "zod/v4";

import * as Enums from "../enums/enums";

export const MatrixInformationSchema = z
  .object({
    dangerRating: z.enum(Enums.DangerRating).nullish(),
    dangerRatingModificator: z.enum(Enums.DangerRatingModificator).nullish(),
    avalancheSize: z.enum(Enums.AvalancheSize).nullish(),
    snowpackStability: z.enum(Enums.SnowpackStability).nullish(),
    frequency: z.enum(Enums.Frequency).nullish(),
    avalancheSizeValue: z.number(),
    snowpackStabilityValue: z.number(),
    frequencyValue: z.number(),
  })
  .partial();

export type MatrixInformationModel = z.infer<typeof MatrixInformationSchema>;

/** The danger rating resulting from the EAWS matrix (without any manual override). */
export function getMatrixDangerRating(matrixInformation: MatrixInformationModel): Enums.DangerRating {
  switch (matrixInformation.snowpackStability) {
    case Enums.SnowpackStability.very_poor:
      switch (matrixInformation.frequency) {
        case Enums.Frequency.many:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.very_high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.very_high;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.moderate;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.some:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.very_high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.moderate;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.few:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.none:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
            case Enums.AvalancheSize.very_large:
            case Enums.AvalancheSize.large:
            case Enums.AvalancheSize.medium:
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        default:
          return Enums.DangerRating.missing;
      }
    case Enums.SnowpackStability.poor:
      switch (matrixInformation.frequency) {
        case Enums.Frequency.many:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.very_high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.moderate;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.some:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.moderate;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.few:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.none:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
            case Enums.AvalancheSize.very_large:
            case Enums.AvalancheSize.large:
            case Enums.AvalancheSize.medium:
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        default:
          return Enums.DangerRating.missing;
      }
    case Enums.SnowpackStability.fair:
      switch (matrixInformation.frequency) {
        case Enums.Frequency.many:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.high;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.some:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.few:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
              return Enums.DangerRating.considerable;
            case Enums.AvalancheSize.very_large:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.large:
              return Enums.DangerRating.moderate;
            case Enums.AvalancheSize.medium:
              return Enums.DangerRating.low;
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        case Enums.Frequency.none:
          switch (matrixInformation.avalancheSize) {
            case Enums.AvalancheSize.extreme:
            case Enums.AvalancheSize.very_large:
            case Enums.AvalancheSize.large:
            case Enums.AvalancheSize.medium:
            case Enums.AvalancheSize.small:
              return Enums.DangerRating.low;
            default:
              return Enums.DangerRating.missing;
          }
        default:
          return Enums.DangerRating.missing;
      }
    case Enums.SnowpackStability.good:
      return Enums.DangerRating.low;
    default:
      return Enums.DangerRating.missing;
  }
}
