import {
  routeAndCatalogContent,
  type CatalogRouterInput,
  type CatalogRouterOutput,
} from './extractors/catalog-router';

export type { CatalogRouterInput, CatalogRouterOutput };

export async function catalogHandbook(input: CatalogRouterInput): Promise<CatalogRouterOutput> {
  return routeAndCatalogContent(input);
}
