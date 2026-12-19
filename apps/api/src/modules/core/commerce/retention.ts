import { age, moduleRules, withParent } from "@/infra/retention/retention-rule";

/** How long the catalog's data is kept (docs/features/commerce/catalog.md, docs/features/data-retention.md). */
export const commerceRules = moduleRules("commerce", [
  withParent({ id: "commerce.products", model: "Product", parent: "Store", personalData: false, description: "A product (its texts, state and address) is deleted when a person deletes it, and with its store. The person who made it is cleared from it when they are deleted." }),
  withParent({ id: "commerce.product_options", model: "ProductOption", parent: "Product", personalData: false, description: "A product's options are deleted with it." }),
  withParent({ id: "commerce.product_option_values", model: "ProductOptionValue", parent: "ProductOption", personalData: false, description: "An option's values are deleted with it." }),
  withParent({ id: "commerce.product_variants", model: "ProductVariant", parent: "Product", personalData: false, description: "A product's variants (price, cost, stock, SKU) are deleted with it." }),
  withParent({ id: "commerce.product_variant_values", model: "ProductVariantValue", parent: "ProductVariant", personalData: false, description: "Which values a variant has are deleted with it." }),
  age({ id: "commerce.stock_movements", model: "StockMovement", personalData: true, field: "createdAt", days: 730, description: "A change of a variant's stock (by how much, the total after, who) is kept two years, and deleted with its variant. The person is cleared from it when they are deleted." }),
  withParent({ id: "commerce.spec_definitions", model: "SpecDefinition", parent: "Store", personalData: false, description: "A store's specs are deleted when a person deletes them, and with the store. A product's values for them are part of the product." }),
  withParent({ id: "commerce.product_buyer_fields", model: "ProductBuyerField", parent: "Product", personalData: false, description: "What a product asks the shopper is deleted with the product. The answers belong to orders, which have their own rules." }),
  withParent({ id: "commerce.product_sections", model: "ProductSection", parent: "Product", personalData: false, description: "A product's formatted sections are deleted when a person removes them, and with the product." }),
  age({ id: "commerce.product_drafts", model: "ProductDraft", personalData: true, field: "createdAt", days: 90, description: "A piece of the Store manager's work (who asked, what they said about the product, how it ended and the credits it took; the draft itself only while it waits for its answer) is deleted 90 days after it, and with its store or its product. The person is cleared from it when they are deleted." }),
  withParent({ id: "commerce.categories", model: "Category", parent: "Store", personalData: false, description: "A store's categories are deleted when a person deletes them, and with the store." }),
  withParent({ id: "commerce.product_categories", model: "ProductCategory", parent: "Product", personalData: false, description: "Which categories a product is in is deleted with the product or the category." }),
  withParent({ id: "commerce.product_pictures", model: "ProductPicture", parent: "Product", personalData: false, description: "Which of the workspace's files a product shows is deleted with the product. The files themselves follow the files' own rules." }),
]);
