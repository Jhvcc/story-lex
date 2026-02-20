import type { CommercialDictionaryProvider } from "@/lib/dictionary/providers/types";

export const oxfordCommercialProvider: CommercialDictionaryProvider = {
  name: "oxford_licensed",
  async lookup() {
    return null;
  },
};

export const cambridgeCommercialProvider: CommercialDictionaryProvider = {
  name: "cambridge_licensed",
  async lookup() {
    return null;
  },
};
