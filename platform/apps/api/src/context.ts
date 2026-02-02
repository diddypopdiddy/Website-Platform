import type Stripe from "stripe";

import type { ContentStore } from "./content/store.js";
import type { Config } from "./config.js";
import type { Db } from "./db/client.js";

export type AppContext = {
  config: Config;
  db: Db;
  stripe: Stripe;
  content: ContentStore;
  certStorageDir: string;
};
