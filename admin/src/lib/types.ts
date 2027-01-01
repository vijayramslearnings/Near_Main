// Shapes returned by the Men Delivery API (see api/src/services and api/src/models).

export type UserRole = 'customer' | 'rider' | 'restaurant' | 'admin';
export type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready' | 'picked_up' | 'delivered' | 'cancelled';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded' | 'cancelled';
export type TransactionStatus = 'pending' | 'succeeded' | 'failed' | 'cancelled';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  restaurant?: string | null;
}

export interface LoginResponse {
  user: AdminUser;
  token: string;
}

/** A Mongo ObjectId as returned by list endpoints, or a populated document with at least a name. */
export type Ref = string | { _id: string; name?: string; [key: string]: unknown };

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface OverviewTotals {
  orders: number;
  activeOrders: number;
  revenue: number;
  deliveredOrders: number;
  customers: number;
  restaurants: number;
  pendingRiders: number;
  onlineRiders: number;
}

export interface OverviewDailyPoint {
  date: string;
  orders: number;
  revenue: number;
}

export interface Overview {
  totals: OverviewTotals;
  daily: OverviewDailyPoint[];
  statusBreakdown: { status: OrderStatus; count: number }[];
  recentOrders: Order[];
}

export interface OrderItem {
  food?: string;
  name: string;
  unitPrice: number;
  quantity: number;
  options?: { name: string; choices: { name: string; price: number }[] }[];
  note?: string;
  lineTotal: number;
}

export interface Order {
  _id: string;
  orderNumber: string;
  customer: Ref;
  restaurant: Ref & { image?: string };
  rider?: Ref | null;
  items: OrderItem[];
  deliveryAddress: { label: string; line: string; lat: number; lng: number };
  pricing: { subtotal: number; deliveryFee: number; discount: number; total: number };
  couponCode?: string;
  status: OrderStatus;
  statusHistory: { status: OrderStatus; at: string; note?: string }[];
  payment: {
    method: 'cod' | 'card';
    status: PaymentStatus;
    stripePaymentIntentId?: string;
    paidAt?: string;
  };
  note?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Customer {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  isActive: boolean;
  createdAt: string;
  orders: number;
  spent: number;
}

export interface Restaurant {
  _id: string;
  name: string;
  description: string;
  image: string;
  cuisines: string[];
  address: string;
  lat: number;
  lng: number;
  phone: string;
  deliveryFee: number;
  minOrder: number;
  prepTimeMinutes: number;
  isOpen: boolean;
  isActive: boolean;
  rating: { average: number; count: number };
  createdAt?: string;
  updatedAt?: string;
}

export type VendorVerificationStatus = 'unlinked' | 'pending' | 'verified' | 'rejected';

export interface AdminVendorGooglePlace {
  placeId: string;
  status: 'pending' | 'verified' | 'rejected';
  name: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  primaryType: string;
  types: string[];
  snapshotAt: string | null;
  verifiedAt: string | null;
  /** Distance between the vendor's saved coordinates and the Google place. */
  linkDistanceMeters: number;
  /** True when the vendor is farther than 250 m and verification would be rejected. */
  coordinateMismatch: boolean;
  /** Informational only: the vendor name does not share words with the Google place name. */
  nameLooksDifferent: boolean;
}

export interface AdminVendor {
  _id: string;
  name: string;
  description: string;
  image: string;
  cuisines: string[];
  address: string;
  lat: number;
  lng: number;
  phone: string;
  deliveryFee: number;
  minOrder: number;
  prepTimeMinutes: number;
  isOpen: boolean;
  isActive: boolean;
  nearbyOrderingEnabled: boolean;
  rating: { average: number; count: number };
  verification: VendorVerificationStatus;
  googlePlaceVerified: boolean;
  googlePlace: AdminVendorGooglePlace | null;
  inventory: {
    totalProducts: number;
    availableProducts: number;
    unavailableProducts: number;
    hasInventory: boolean;
  };
  eligibility: {
    verified: boolean;
    active: boolean;
    enabled: boolean;
    open: boolean;
    hasInventory: boolean;
    eligible: boolean;
    orderingAvailable: boolean;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminVendorListResponse extends Paginated<AdminVendor> {
  summary: {
    total: number;
    verified: number;
    pending: number;
    rejected: number;
    unlinked: number;
  };
}

export interface Category {
  _id: string;
  name: string;
  image: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FoodOptionChoice {
  name: string;
  price: number;
}

export interface FoodOption {
  name: string;
  required: boolean;
  multiple: boolean;
  choices: FoodOptionChoice[];
}

export interface Food {
  _id: string;
  restaurant: Ref;
  category: Ref;
  name: string;
  description: string;
  image: string;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  options: FoodOption[];
  createdAt?: string;
  updatedAt?: string;
}

export interface RiderDocument {
  type: string;
  fileUrl: string;
  uploadedAt?: string;
}

export interface RiderRecentDelivery {
  orderId: string;
  orderNumber: string;
  deliveredAt?: string;
  deliveryFee: number;
  total: number;
}

export interface RiderStats {
  deliveries: number;
  activeDeliveries: number;
  earnings: number;
  recentDeliveries: RiderRecentDelivery[];
}

export interface Rider {
  _id: string;
  user: Ref & { email?: string; phone?: string; isActive?: boolean };
  vehicleType: string;
  vehicleNumber: string;
  licenseNumber: string;
  documents: RiderDocument[];
  approvalStatus: ApprovalStatus;
  rejectionReason: string;
  isOnline: boolean;
  currentLocation?: { lat: number; lng: number; updatedAt?: string };
  rating: { average: number; count: number };
  stats?: RiderStats;
  createdAt: string;
  updatedAt?: string;
}

export interface Transaction {
  _id: string;
  order?: { _id: string; orderNumber?: string } | string | null;
  user?: { _id: string; name?: string; email?: string } | string;
  amount: number;
  method: 'cod' | 'card';
  type: 'payment' | 'refund';
  status: TransactionStatus;
  providerRef?: string;
  createdAt: string;
}

export interface TransactionsPage extends Paginated<Transaction> {
  totals: { _id: 'payment' | 'refund'; amount: number; count: number }[];
}

export interface Coupon {
  _id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount: number;
  usageLimit: number;
  usedCount: number;
  expiresAt?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface ReportsSummary {
  totalOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  activeOrders: number;
  deliveredRevenue: number;
  averageOrderValue: number;
  totalCustomers: number;
  newCustomers: number;
  totalRiders: number;
  approvedRiders: number;
  onlineRiders: number;
}

export interface Reports {
  summary: ReportsSummary;
  ordersByStatus: { status: OrderStatus; count: number }[];
  topRestaurants: { name: string; orders: number; revenue: number }[];
  topFoods: { name: string; quantity: number; revenue: number }[];
  topCustomers: { name: string; email: string; orders: number; spent: number }[];
  riderPerformance: {
    riderId: string;
    name: string;
    delivered: number;
    active: number;
    totalAssigned: number;
    earnings: number;
    rating: number;
    ratingCount: number;
    online: boolean;
  }[];
  paymentMix: { method: string; count: number }[];
  ratingDistribution: { rating: number; count: number }[];
}

export interface AdminReview {
  _id: string;
  order?: { _id: string; orderNumber?: string } | string | null;
  customer?: Ref | null;
  restaurant?: Ref | null;
  rider?: Ref | null;
  rating: number;
  riderRating?: number;
  comment: string;
  createdAt: string;
}

export interface StaffUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  restaurant?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

// ---------- Write payloads (match the zod validators on the API) ----------

export interface RestaurantInput {
  name: string;
  description: string;
  image: string;
  cuisines: string[];
  address: string;
  lat: number;
  lng: number;
  phone: string;
  deliveryFee: number;
  minOrder: number;
  prepTimeMinutes: number;
  isOpen: boolean;
  isActive?: boolean;
}

export interface CategoryInput {
  name: string;
  image: string;
  isActive: boolean;
}

export interface FoodInput {
  restaurant: string;
  category: string;
  name: string;
  description: string;
  image: string;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  options: FoodOption[];
}

export interface CouponInput {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount: number;
  usageLimit: number;
  expiresAt?: string;
  isActive: boolean;
}

export interface StaffInput {
  name: string;
  email: string;
  password: string;
  role: 'restaurant' | 'admin';
  restaurant?: string;
}
