import type { AlbinaLanguage } from "app/models/text.model";
import type { BlogData, BlogService } from "app/providers/blog-service/blog.service";
import { lastValueFrom } from "rxjs";

/** Blog language of a region; see albina-euregio/albina-admin-gui#457. */
function blogLanguage(regionCode: string): AlbinaLanguage {
  const country = regionCode.slice(0, 2).toLowerCase();
  return (country === "at" || country === "ch" ? "de" : country) as AlbinaLanguage;
}

/** Blog posts per region, restricted to the range. */
export async function loadBlogs(
  blogService: BlogService,
  startDate: string,
  endDate: string,
  regionCodes: readonly string[],
  onStep: () => void = () => undefined,
): Promise<BlogData[]> {
  // local days, like the observations
  const start = Date.parse(`${startDate}T00:00:00.000`);
  const end = Date.parse(`${endDate}T23:59:59.999`);
  if (Number.isNaN(start) || Number.isNaN(end) || start > end) return [];
  const blogs = await Promise.all(
    regionCodes.map(async (regionCode) => {
      const blog = await lastValueFrom(
        blogService.loadBlogsForRegion(
          regionCode,
          blogLanguage(regionCode),
          new Date(start).toISOString(),
          new Date(end).toISOString(),
        ),
      );
      onStep();
      return blog;
    }),
  );
  return blogs.map((blog) => ({
    ...blog,
    blogItems: blog.blogItems.filter((item) => {
      const published = Date.parse(item.published);
      return published >= start && published <= end;
    }),
  }));
}
