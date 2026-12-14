import { z } from "zod/v4";

import * as Enums from "../enums/enums";
import { ZSchema } from "../shared/zod-util";
import { getMatrixDangerRating, MatrixInformationSchema } from "./matrix-information.model";

export const AvalancheProblemSchema = z.object({
  avalancheProblem: z.enum(Enums.AvalancheProblem).nullish(),
  avalancheType: z.enum(Enums.AvalancheType).nullish(),
  aspects: z
    .enum(Enums.Aspect)
    .array()
    .default(() => []),
  elevationHigh: z.number().nullish(),
  treelineHigh: z.boolean().default(false),
  elevationLow: z.number().nullish(),
  treelineLow: z.boolean().default(false),
  dangerRatingDirection: z.enum(Enums.DangerRatingDirection).nullish(),
  eawsMatrixInformation: MatrixInformationSchema.default(() => MatrixInformationSchema.parse({})),
});

export class AvalancheProblemModel extends ZSchema(AvalancheProblemSchema) {
  setAvalancheProblem(avalancheProblem: Enums.AvalancheProblem) {
    this.avalancheProblem = avalancheProblem;
    this.avalancheType = undefined;
    switch (this.avalancheProblem) {
      case "wind_slab":
      case "persistent_weak_layers":
        this.avalancheType = Enums.AvalancheType.slab;
        break;
      case "gliding_snow":
        this.avalancheType = Enums.AvalancheType.glide;
        break;
      default:
        break;
    }
  }

  get matrixInformation() {
    return this.eawsMatrixInformation;
  }

  set matrixInformation(v) {
    this.eawsMatrixInformation = v;
  }

  getDangerRating() {
    return this.matrixInformation.dangerRating;
  }

  /**
   * Discards a manually overridden danger rating, so that the danger rating is the one resulting from the EAWS matrix.
   * @returns whether the danger rating was overridden
   */
  resetDangerRatingOverride(): boolean {
    const matrixDangerRating = getMatrixDangerRating(this.matrixInformation);
    if (this.matrixInformation.dangerRating === matrixDangerRating) {
      return false;
    }
    this.matrixInformation.dangerRating = matrixDangerRating;
    this.matrixInformation.dangerRatingModificator = undefined;
    return true;
  }

  hasElevationHigh() {
    return this.treelineHigh || this.elevationHigh;
  }

  hasElevationLow() {
    return this.treelineLow || this.elevationLow;
  }
}
