/**
 * The image URL for a club's stored logo (club_data.club_logo_file_id), or null for no logo.
 * TODO: logo file storage isn't chosen yet (Club Config's Upload Logo is disabled). Until it is, only
 * an absolute http(s) URL or a site path is shown; map storage file ids to URLs here once it exists.
 */
export function clubLogoSrc(fileId: string | null | undefined): string | null {
  const id = fileId?.trim();
  if (!id) return null;
  if (/^https?:\/\//i.test(id) || (id.startsWith("/") && !id.startsWith("//"))) return id;
  return null;
}
