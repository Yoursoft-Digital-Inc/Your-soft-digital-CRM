export function usesZodoReferenceDesign(routePath: string): boolean {
  return routePath !== '/dashboard'
    && routePath !== '/leads/sources'
    && !routePath.startsWith('/lead-sources/');
}
