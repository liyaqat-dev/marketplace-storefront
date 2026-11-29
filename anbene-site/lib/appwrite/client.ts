import { Account, Channel, Client, Realtime, Storage, TablesDB, Teams } from "appwrite";

// Public project configuration only. Never place an Appwrite API key in browser code.
export const APPWRITE_ENDPOINT = "https://sgp.cloud.appwrite.io/v1";
export const APPWRITE_PROJECT_ID = "6b0b1e4a00330c69a078";
export const APPWRITE_DATABASE_ID = "anbene_store";
export const APPWRITE_ADMIN_TEAM_ID = "anbene_admins";
export const APPWRITE_PRODUCT_IMAGES_BUCKET_ID = "product_images";
export const APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID = "storefront_products";

export const appwriteClient = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT_ID);

export const account = new Account(appwriteClient);
export const realtime = new Realtime(appwriteClient);
export { Channel };
export const tablesDB = new TablesDB(appwriteClient);
export const storage = new Storage(appwriteClient);
export const teams = new Teams(appwriteClient);
