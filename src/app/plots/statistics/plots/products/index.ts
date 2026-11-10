import { definePlot } from "../../core/plot-definition";
import { productsOption } from "./products.chart";
import { computeProducts } from "./products.data";

export const productsPlot = definePlot({
  id: "products",
  category: "region-level",
  type: "stacked-bar",
  requires: ["bulletins", "blogs", "trainings"],
  regionFilter: "regions",
  compute: computeProducts,
  isEmpty: (data) => data.timestamps.length === 0,
  toOption: productsOption,
});
