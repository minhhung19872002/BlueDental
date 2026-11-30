import { useMemo } from "react";
import { isAddedLaboService } from "@/hooks/useLaboPickers";
import { LABO_GROUP } from "../laboTabs";
import { useLaboCatalogOptions, type LaboCatalogItem } from "./laboCatalogListApi";

/** A Dịch vụ of Dịch vụ Labo — since R-1340 always one the branch added (P1311). */
export type LaboMaterialGroupItem = LaboCatalogItem;

/**
 * The Dịch vụ the branch added (P1311), in the server's order — priority,
 * then newest. The three fixed groups of BA P1011 are gone (R-1340), and a
 * group made before P1011 stays in the database for the old orders that name
 * its materials, but the catalog no longer lists it.
 */
export function adaptMaterialGroups(rows: LaboCatalogItem[]): LaboMaterialGroupItem[] {
  return rows.filter(isAddedLaboService);
}

/** The groups panel of Dịch vụ Labo, searched on the server. */
export function useLaboMaterialGroups(filter?: string) {
  const query = useLaboCatalogOptions(LABO_GROUP.Material, filter);
  const groups = useMemo(() => adaptMaterialGroups(query.data ?? []), [query.data]);
  return { groups, isLoading: query.isLoading, isFetching: query.isFetching };
}
