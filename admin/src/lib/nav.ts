import {
  BarChart3,
  Bike,
  LayoutDashboard,
  MapPinned,
  Receipt,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Tags,
  Ticket,
  UserCog,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  title: string;
  description: string;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        icon: LayoutDashboard,
        title: 'Dashboard',
        description: 'Live snapshot of orders, revenue, customers and riders.',
        end: true,
      },
      {
        to: '/reports',
        label: 'Reports',
        icon: BarChart3,
        title: 'Reports',
        description: 'Revenue, orders, customers, restaurants, riders and payments.',
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        to: '/orders',
        label: 'Orders',
        icon: ShoppingBag,
        title: 'Orders',
        description: 'Track every order and move it through the delivery pipeline.',
      },
      {
        to: '/riders',
        label: 'Riders',
        icon: Bike,
        title: 'Riders',
        description: 'Review rider applications, documents and approvals.',
      },
      {
        to: '/customers',
        label: 'Customers',
        icon: Users,
        title: 'Customers',
        description: 'Browse customer accounts, order history and access.',
      },
      {
        to: '/transactions',
        label: 'Transactions',
        icon: Receipt,
        title: 'Transactions',
        description: 'Payments and refunds recorded for orders.',
      },
      {
        to: '/reviews',
        label: 'Reviews',
        icon: Star,
        title: 'Reviews',
        description: 'Customer ratings and comments for restaurants and riders.',
      },
    ],
  },
  {
    label: 'Catalog',
    items: [
      {
        to: '/restaurants',
        label: 'Restaurants',
        icon: Store,
        title: 'Restaurants',
        description: 'Manage partner restaurants, availability and delivery settings.',
      },
      {
        to: '/foods',
        label: 'Foods',
        icon: UtensilsCrossed,
        title: 'Foods',
        description: 'Manage menu items, prices and options across restaurants.',
      },
      {
        to: '/vendors',
        label: 'Nearby Vendors',
        icon: MapPinned,
        title: 'Nearby Vendors',
        description:
          'Verify which registered vendors own a Google Place, review their inventory and control NEAR ordering eligibility in nearby discovery.',
      },
      {
        to: '/categories',
        label: 'Categories',
        icon: Tags,
        title: 'Categories',
        description: 'Organise the catalog into food categories.',
      },
    ],
  },
  {
    label: 'Growth',
    items: [
      {
        to: '/coupons',
        label: 'Coupons',
        icon: Ticket,
        title: 'Coupons',
        description: 'Create and control discount codes.',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        to: '/staff',
        label: 'Staff',
        icon: UserCog,
        title: 'Staff',
        description: 'Accounts for restaurant owners and administrators.',
      },
      {
        to: '/settings',
        label: 'Settings',
        icon: Settings,
        title: 'Settings',
        description: 'Your profile, password and workspace preferences.',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export function findNavItem(pathname: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}
