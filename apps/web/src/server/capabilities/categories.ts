import { Effect } from "effect"
import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from "@tracker/db"
import { createCategorySchema, updateCategorySchema } from "@tracker/shared"
import { defineContract, implement, orNotFound, query, withId } from "./core"
import { Empty, IdInput } from "./inputs"

export const listCategories = implement(
  defineContract({ name: "list_categories", description: "List all expense categories, sorted by name.", input: Empty }),
  () => query((db) => getCategories(db)),
)

export const getCategory = implement(
  defineContract({ name: "get_category", description: "Get one category by id.", input: IdInput }),
  ({ id }) => query((db) => getCategoryById(db, id)).pipe(Effect.flatMap(orNotFound("Category not found"))),
)

export const createCategoryCap = implement(
  defineContract({
    name: "create_category",
    description: "Create an expense category. Names are unique; color is a #RRGGBB hex.",
    input: createCategorySchema,
    mutates: true,
  }),
  (input) => query((db) => createCategory(db, input)),
)

export const updateCategoryCap = implement(
  defineContract({ name: "update_category", description: "Update a category's name, color or icon.", input: withId(updateCategorySchema), mutates: true }),
  ({ id, ...rest }) => query((db) => updateCategory(db, id, rest)).pipe(Effect.flatMap(orNotFound("Category not found"))),
)

export const deleteCategoryCap = implement(
  defineContract({
    name: "delete_category",
    description: "Delete a category. Its transactions and recurring rules become uncategorized; its budget is removed.",
    input: IdInput,
    mutates: true,
  }),
  ({ id }) =>
    query((db) => deleteCategory(db, id)).pipe(
      Effect.flatMap(orNotFound("Category not found")),
      Effect.as({ success: true as const }),
    ),
)

export const categoryCapabilities = [listCategories, getCategory, createCategoryCap, updateCategoryCap, deleteCategoryCap]
