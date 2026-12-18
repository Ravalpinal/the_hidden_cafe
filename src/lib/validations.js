import { z } from "zod";
import {
  USER_ROLES,
  FOOD_TYPES,
  PAYMENT_METHODS,
  ORDER_STATUSES,
  PRINT_JOB_STATUSES,
} from "./constants";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password is too long"),
});

export const createUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name is too long"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  role: z.enum([
    USER_ROLES.OWNER,
    USER_ROLES.MANAGER,
    USER_ROLES.STAFF,
    USER_ROLES.KITCHEN,
  ]),
  canCollectPayment: z.boolean().optional().default(false),
});

export const updateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name is too long")
    .optional(),
  role: z
    .enum([
      USER_ROLES.OWNER,
      USER_ROLES.MANAGER,
      USER_ROLES.STAFF,
      USER_ROLES.KITCHEN,
    ])
    .optional(),
  canCollectPayment: z.boolean().optional(),
  isActive: z.boolean().optional(),
  password: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128, "Password is too long")
    .optional()
    .or(z.literal("")),
});

export const updateSettingsSchema = z.object({
  cafeName: z.string().trim().min(2, "Cafe name is required").max(120),
  tagline: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(240).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email("Invalid email")
    .optional()
    .nullable()
    .or(z.literal("")),
  taxRatePercent: z.coerce
    .number()
    .min(0, "Tax rate cannot be negative")
    .max(50, "Tax rate cannot exceed 50%"),
  taxLabel: z.string().trim().min(1, "Tax label is required").max(20),
  isTaxInclusive: z.boolean(),
  allowPartialPayments: z.boolean(),
  autoPrintKitchen: z.boolean(),
  printRetryLimit: z.coerce.number().int().min(1).max(10),
  currencySymbol: z.string().trim().min(1).max(6),
  receiptFooter: z.string().trim().max(240).optional().nullable(),
  kitchenSoundEnabled: z.boolean(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().max(240).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  isArchived: z.boolean().optional(),
});

export const productVariantInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Variant name is required").max(60),
  price: z.coerce.number().min(0, "Variant price must be 0 or greater").max(99999),
  isDefault: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const productAddOnLinkSchema = z.object({
  addOnId: z.string().min(1),
  maxQuantity: z.coerce.number().int().min(1).max(10).default(2),
  isRequired: z.boolean().default(false),
  customPrice: z
    .union([z.coerce.number().min(0).max(99999), z.literal(""), z.null()])
    .optional()
    .transform((val) => (val === "" || val === undefined ? null : val)),
});

export const productSchema = z.object({
  categoryId: z.string().min(1, "Category is required"),
  name: z.string().trim().min(2, "Product name is required").max(120),
  description: z.string().trim().max(500).optional().nullable(),
  basePrice: z.coerce.number().min(0, "Price must be 0 or greater").max(99999),
  priceLabel: z.string().trim().max(30).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  foodType: z.enum([
    FOOD_TYPES.VEG,
    FOOD_TYPES.NON_VEG,
    FOOD_TYPES.EGG,
    FOOD_TYPES.VEGAN,
  ]),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isArchived: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  variants: z.array(productVariantInputSchema).optional().default([]),
  addOns: z.array(productAddOnLinkSchema).optional().default([]),
});

export const addOnSchema = z.object({
  name: z.string().trim().min(2, "Add-on name is required").max(80),
  type: z.enum(["ADD_ON", "TOPPING"]).default("ADD_ON"),
  price: z.coerce.number().min(0, "Price must be 0 or greater").max(99999),
  foodType: z
    .enum([FOOD_TYPES.VEG, FOOD_TYPES.NON_VEG, FOOD_TYPES.EGG, FOOD_TYPES.VEGAN])
    .default(FOOD_TYPES.VEG),
  isAvailable: z.boolean().default(true),
  isArchived: z.boolean().optional(),
});

export const tableSchema = z.object({
  tableNumber: z
    .string()
    .trim()
    .min(1, "Table number is required")
    .max(24, "Table number is too long"),
  displayName: z.string().trim().max(60).optional().nullable(),
  capacity: z.coerce
    .number()
    .int()
    .min(1, "Capacity must be at least 1")
    .max(40, "Capacity cannot exceed 40")
    .default(4),
  isActive: z.boolean().default(true),
});

export const orderItemAddOnInputSchema = z.object({
  addOnId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(10).default(1),
});

export const orderItemInputSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().min(1).max(50),
  specialInstructions: z.string().trim().max(200).optional().nullable(),
  addOns: z.array(orderItemAddOnInputSchema).optional().default([]),
});

export const createOrderSchema = z.object({
  tableToken: z.string().min(1, "Table token is required"),
  requireScanCookie: z.boolean().optional().default(false),
  idempotencyKey: z.string().trim().min(8).max(100).optional().nullable(),
  customerName: z.string().trim().max(80).optional().nullable(),
  specialInstructions: z.string().trim().max(300).optional().nullable(),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Your cart is empty. Please add at least one item.")
    .max(100),
});

export const recordPaymentSchema = z.object({
  action: z.enum(["COLLECT", "REFUND", "MARK_FAILED"]).default("COLLECT"),
  method: z.enum([
    PAYMENT_METHODS.CASH,
    PAYMENT_METHODS.UPI,
    PAYMENT_METHODS.CARD,
  ]),
  amount: z.coerce
    .number()
    .positive("Amount must be greater than 0")
    .max(999999),
  idempotencyKey: z.string().trim().min(8).max(100).optional().nullable(),
  referenceNumber: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    ORDER_STATUSES.NEW,
    ORDER_STATUSES.ACCEPTED,
    ORDER_STATUSES.PREPARING,
    ORDER_STATUSES.READY,
    ORDER_STATUSES.SERVED,
    ORDER_STATUSES.COMPLETED,
  ]),
  note: z.string().trim().max(240).optional().nullable(),
});

export const cancelOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Please enter a cancellation reason (min 3 characters)")
    .max(300),
});

export const kitchenOrderStatusSchema = z.object({
  status: z.enum([
    ORDER_STATUSES.NEW,
    ORDER_STATUSES.PREPARING,
    ORDER_STATUSES.READY,
  ]),
  note: z.string().trim().max(240).optional().nullable(),
});

export const createPrintJobSchema = z.object({
  orderId: z.string().min(1, "Order ID is required"),
});

export const updatePrintJobSchema = z.object({
  status: z.enum([
    PRINT_JOB_STATUSES.CLAIMED,
    PRINT_JOB_STATUSES.PRINTING,
    PRINT_JOB_STATUSES.PRINTED,
    PRINT_JOB_STATUSES.FAILED,
  ]),
  lastError: z.string().trim().max(500).optional().nullable(),
});
