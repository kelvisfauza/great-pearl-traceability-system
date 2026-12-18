import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "@/lib/router-compat";
import { useState } from "react";
import { 
  Package, 
  FlaskConical, 
  Warehouse, 
  ShoppingCart,
  ArrowLeft,
  Wallet,
  Users,
  MapPin,
  BarChart3,
  Leaf,
  Truck,
  Factory,
  Cog,
  ShoppingBag,
  Monitor,
  Shield,
  ShieldAlert,
  Home,
  CreditCard,
  Clock,
  ArrowLeftRight,
  Calculator,
  FileText,
  ArrowRight,
  Smartphone,
  CalendarDays,
  FileSpreadsheet,
  BookMarked,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigationActionCounts } from "@/hooks/useNavigationActionCounts";
import NavigationActionBadge from "@/components/NavigationActionBadge";

// Department to navigation mapping
const DEPARTMENT_NAV_CONFIG: Record<string, { 
  section: string; 
  items: { icon: any; label: string; path: string; permission?: string; children?: { icon: any; label: string; path: string; adminOnly?: boolean }[] }[] 
}[]> = {
  'Store': [
    {
      section: "Store Operations",
      items: [
        { icon: Package, label: "Coffee Receipts", path: "/v2/store", permission: "Store Management" },
        { icon: Warehouse, label: "Inventory", path: "/v2/inventory", permission: "Store Management" },
        { icon: Leaf, label: "EUDR", path: "/v2/eudr", permission: "Store Management" },
      ]
    }
  ],
  'Quality Control': [
    {
      section: "Quality Operations",
      items: [
        { icon: FlaskConical, label: "Quality Check", path: "/v2/quality", permission: "Quality Control" },
        { icon: Package, label: "Pending Lots", path: "/v2/quality", permission: "Quality Control" },
      ]
    }
  ],
  'Quality': [
    {
      section: "Quality Operations",
      items: [
        { icon: FlaskConical, label: "Quality Check", path: "/v2/quality", permission: "Quality Control" },
      ]
    }
  ],
  'Sales': [
    {
      section: "Sales Operations",
      items: [
        { icon: ShoppingCart, label: "Sales", path: "/v2/sales", permission: "Sales Marketing" },
        { icon: Warehouse, label: "Inventory", path: "/v2/inventory", permission: "Store Management" },
      ]
    }
  ],
  'Sales & Marketing': [
    {
      section: "Sales Operations",
      items: [
        { icon: ShoppingCart, label: "Sales", path: "/v2/sales", permission: "Sales Marketing" },
      ]
    }
  ],
  'Finance': [
    {
      section: "Finance Operations",
      items: [
        { icon: Wallet, label: "Payments", path: "/v2/finance", permission: "Finance" },
      ]
    }
  ],
  'Human Resources': [
    {
      section: "HR Operations",
      items: [
        { icon: Users, label: "HR Dashboard", path: "/v2/hr", permission: "Human Resources", children: [{ icon: CalendarDays, label: "Leave Requests", path: "/admin/leave-requests", adminOnly: true }] },
        { icon: CreditCard, label: "Salary Advances", path: "/v2/hr/salary-advances", permission: "Human Resources" },
        { icon: Clock, label: "Time Deductions", path: "/v2/hr/time-deductions", permission: "Human Resources" },
        { icon: ShieldAlert, label: "Absence Appeals", path: "/v2/hr/absence-appeals", permission: "Human Resources" },
        { icon: Wallet, label: "Per Diem", path: "/v2/hr/per-diem", permission: "Human Resources" },
        { icon: Calculator, label: "Payroll & Statutory", path: "/v2/hr/payroll", permission: "Human Resources" },
        { icon: Smartphone, label: "Monthly Airtime", path: "/v2/hr/airtime", permission: "Human Resources" },
      ]
    }
  ],
  'Field Operations': [
    {
      section: "Field Operations",
      items: [
        { icon: MapPin, label: "Field Ops", path: "/v2/field-operations", permission: "Field Operations" },
      ]
    }
  ],
  'Data Analysis': [
    {
      section: "Trade",
      items: [
        { icon: BarChart3, label: "Trade", path: "/v2/analytics", permission: "Data Analysis", children: [{ icon: BookMarked, label: "Coffee Bookings", path: "/coffee-bookings", adminOnly: true }] },
      ]
    }
  ],
  'EUDR Documentation': [
    {
      section: "EUDR",
      items: [
        { icon: Leaf, label: "EUDR", path: "/v2/eudr", permission: "EUDR Documentation" },
      ]
    }
  ],
  'Logistics': [
    {
      section: "Logistics",
      items: [
        { icon: Truck, label: "Logistics", path: "/v2/logistics", permission: "Logistics" },
      ]
    }
  ],
  'Processing': [
    {
      section: "Processing",
      items: [
        { icon: Factory, label: "Processing", path: "/v2/processing", permission: "Processing" },
      ]
    }
  ],
  'Milling': [
    {
      section: "Milling",
      items: [
        { icon: Cog, label: "Milling", path: "/v2/milling", permission: "Milling" },
      ]
    }
  ],
  'Procurement': [
    {
      section: "Procurement",
      items: [
        { icon: ShoppingBag, label: "Procurement", path: "/v2/procurement", permission: "Procurement", children: [{ icon: FileText, label: "Procurement Review", path: "/procurement-review" }, { icon: FileText, label: "Payment Tracker", path: "/payment-tracker" }] },
      ]
    }
  ],
  'Reports': [
    { section: "Reports", items: [
      { icon: FileText, label: "Reports", path: "/reports", permission: "Reports", children: [{ icon: FileSpreadsheet, label: "Excel Reports", path: "/admin/excel-reports", adminOnly: true }] },
      { icon: FileText, label: "Operational Reports", path: "/operational-reports", permission: "Operational Reports" },
    ] },
  ],
  'IT': [
    {
      section: "IT",
      items: [
        { icon: Monitor, label: "IT Dashboard", path: "/v2/it", permission: "IT Management" },
      ]
    }
  ],
  'IT Department': [
    {
      section: "IT",
      items: [
        { icon: Monitor, label: "IT Dashboard", path: "/v2/it", permission: "IT Management" },
      ]
    }
  ],
  'Administration': [
    {
      section: "All Departments",
      items: [
        { icon: Shield, label: "Admin", path: "/v2/admin" },
        { icon: Package, label: "Store", path: "/v2/store" },
        { icon: FlaskConical, label: "Quality", path: "/v2/quality" },
        { icon: Warehouse, label: "Inventory", path: "/v2/inventory" },
        { icon: ShoppingCart, label: "Sales", path: "/v2/sales" },
        { icon: Wallet, label: "Finance", path: "/v2/finance" },
        { icon: Users, label: "HR", path: "/v2/hr" },
      ]
    }
  ],
};

// Admin gets all departments
const ADMIN_NAV = [
  {
    section: "All Departments",
    items: [
      { icon: Shield, label: "Admin", path: "/v2/admin" },
      { icon: Package, label: "Store", path: "/v2/store" },
      { icon: FlaskConical, label: "Quality", path: "/v2/quality" },
      { icon: Warehouse, label: "Inventory", path: "/v2/inventory" },
      { icon: ShoppingCart, label: "Sales", path: "/v2/sales" },
      { icon: Wallet, label: "Finance", path: "/v2/finance" },
      { icon: Users, label: "HR", path: "/v2/hr", children: [{ icon: CalendarDays, label: "Leave Requests", path: "/admin/leave-requests" }] },
      { icon: Smartphone, label: "Monthly Airtime", path: "/v2/hr/airtime" },
      { icon: MapPin, label: "Field Ops", path: "/v2/field-operations" },
      { icon: BarChart3, label: "Trade", path: "/v2/analytics", children: [{ icon: BookMarked, label: "Coffee Bookings", path: "/coffee-bookings" }] },
      { icon: Leaf, label: "EUDR", path: "/v2/eudr" },
      { icon: ShoppingBag, label: "Procurement", path: "/v2/procurement", children: [{ icon: FileText, label: "Procurement Review", path: "/procurement-review" }, { icon: FileText, label: "Payment Tracker", path: "/payment-tracker" }] },
      { icon: Truck, label: "Logistics", path: "/v2/logistics" },
      { icon: Cog, label: "Milling", path: "/v2/milling" },
    ]
  },
  {
    section: "Reports",
    items: [
      { icon: FileText, label: "Reports", path: "/reports", children: [{ icon: FileSpreadsheet, label: "Excel Reports", path: "/admin/excel-reports" }] },
    ]
  },
  {
    section: "Admin",
    items: [
      { icon: FileText, label: "Excel Work Rewards", path: "/excel-loyalty" },
      { icon: Wallet, label: "Budget Wallet", path: "/budget-wallet" },
      { icon: Wallet, label: "Budget Management", path: "/admin/budget-management" },
      { icon: ArrowLeftRight, label: "System Transactions", path: "/admin/system-transactions" },
      { icon: FileText, label: "User Statement", path: "/admin/user-statement" },
      { icon: FileText, label: "Backfill Trace", path: "/admin/backfill-trace" },
      { icon: ShieldAlert, label: "Wallet Audit", path: "/admin/wallet-audit" },
      { icon: Clock, label: "Balances @ Time", path: "/admin/point-in-time-balances" },
      { icon: CreditCard, label: "Overdraft Admin", path: "/admin/overdraft" },
      { icon: BarChart3, label: "Overdraft Analytics", path: "/admin/overdraft-analytics" },
      { icon: Cog, label: "System Settings", path: "/admin/system-settings" },
    ]
  }
];

const V2Navigation = () => {
  const location = useLocation();
  const { employee, isAdmin } = useAuth();
  const [openGroups, setOpenGroups] = useState<string[]>(["/v2/procurement", "/v2/hr", "/v2/analytics", "/reports"]);

  const hasPermission = (permission?: string) => {
    if (!permission) return true;
    if (isAdmin()) return true;
    // Check exact match OR any granular permission (e.g. "Procurement:view" matches "Procurement")
    return employee?.permissions?.includes(permission) || 
      employee?.permissions?.some(p => p.startsWith(permission + ':'));
  };

  const mergeNavigationSections = (
    sections: { section: string; items: { icon: any; label: string; path: string; permission?: string; children?: { icon: any; label: string; path: string; adminOnly?: boolean }[] }[] }[]
  ) => {
    const sectionMap = new Map<string, { section: string; items: { icon: any; label: string; path: string; permission?: string; children?: { icon: any; label: string; path: string; adminOnly?: boolean }[] }[] }>();

    sections.forEach((section) => {
      const existingSection = sectionMap.get(section.section);

      if (!existingSection) {
        sectionMap.set(section.section, {
          section: section.section,
          items: [...section.items],
        });
        return;
      }

      const existingKeys = new Set(existingSection.items.map((item) => `${item.path}-${item.label}`));
      section.items.forEach((item) => {
        const key = `${item.path}-${item.label}`;
        if (!existingKeys.has(key)) {
          existingSection.items.push(item);
          existingKeys.add(key);
        }
      });
    });

    return Array.from(sectionMap.values());
  };

  // Get navigation items based on department and granted module permissions
  const getNavItems = () => {
    if (isAdmin()) {
      return ADMIN_NAV;
    }
    
    const department = employee?.department || '';
    const departmentSections = DEPARTMENT_NAV_CONFIG[department] || [];

    const permissionSections = Object.values(DEPARTMENT_NAV_CONFIG).flatMap((sections) =>
      sections.flatMap((section) => {
        const permittedItems = section.items.filter((item) => item.permission && hasPermission(item.permission));
        return permittedItems.length > 0
          ? [{ section: section.section, items: permittedItems }]
          : [];
      })
    );

    return mergeNavigationSections([...departmentSections, ...permissionSections, {
      section: "Admin",
      items: [{ icon: Wallet, label: "Budget Wallet", path: "/budget-wallet" }],
    }]);
  };

  const navItems = getNavItems();
  const actionCount = useNavigationActionCounts(navItems.flatMap(section => section.items.filter((item: any) => hasPermission(item.permission)).flatMap((item: any) => [item.path, ...(item.children || []).filter((child: any) => !child.adminOnly || isAdmin()).map((child: any) => child.path)])));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          {employee?.department || 'V2'} Dashboard
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Back to V1 */}
        <Button
          variant="outline"
          className="w-full justify-start"
          asChild
        >
          <Link to="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to V1
          </Link>
        </Button>

        {/* Switch to V3 */}
        <Button
          variant="outline"
          className="w-full justify-start"
          asChild
        >
          <Link to="/v3">
            <ArrowRight className="mr-2 h-4 w-4" />
            Switch to V3 (Export)
          </Link>
        </Button>

        {/* My Dashboard */}
        <Button
          variant="ghost"
          className="w-full justify-start"
          asChild
        >
          <Link to="/v2">
            <Home className="mr-2 h-4 w-4" />
            My Dashboard
          </Link>
        </Button>

        {/* Navigation Items */}
        {navItems.map((section) => (
          <div key={section.section} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground px-2">
              {section.section}
            </h3>
            <nav className="flex flex-col gap-1">
              {section.items.map((item: any) => {
                if (!hasPermission(item.permission)) return null;
                
                const Icon = item.icon;
                const isActive = location.pathname === item.path || 
                  (item.path !== '/v2' && location.pathname.startsWith(item.path));
                
                return (
                  <div key={item.path + item.label}>
                  <div className="flex items-center">
                  <Button
                    variant={isActive ? "default" : "ghost"}
                    className="flex-1 min-w-0 justify-start"
                    asChild
                  >
                    <Link to={item.path}>
                      <Icon className="mr-2 h-4 w-4" />
                      <span className="min-w-0 flex-1 whitespace-normal text-left">{item.label}</span>
                      <NavigationActionBadge state={actionCount(item.path)} />
                    </Link>
                  </Button>
                  {item.children?.some((child: any) => !child.adminOnly || isAdmin()) && (
                    <Button variant="ghost" size="icon" className="shrink-0" aria-label={`Toggle ${item.label} links`} aria-expanded={openGroups.includes(item.path)} onClick={() => setOpenGroups(prev => prev.includes(item.path) ? prev.filter(path => path !== item.path) : [...prev, item.path])}><ChevronDown className="h-4 w-4" /></Button>
                  )}
                  </div>
                  {openGroups.includes(item.path) && item.children?.filter((child: any) => !child.adminOnly || isAdmin()).map((child: any) => (
                    <Button key={child.path} variant={location.pathname === child.path ? "secondary" : "ghost"} className="w-[calc(100%-1.5rem)] ml-6 justify-start" asChild><Link to={child.path}><child.icon className="mr-2 h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 whitespace-normal text-left">{child.label}</span><NavigationActionBadge state={actionCount(child.path)} /></Link></Button>
                  ))}
                  </div>
                );
              })}
            </nav>
          </div>
        ))}

        {/* User Info */}
        <div className="pt-4 border-t">
          <p className="text-xs text-muted-foreground px-2">
            Logged in as:
          </p>
          <p className="text-sm font-medium px-2">{employee?.name}</p>
          <p className="text-xs text-muted-foreground px-2">{employee?.role}</p>
          <p className="text-xs text-muted-foreground px-2">{employee?.department}</p>
        </div>
      </CardContent>
    </Card>
  );
};

export default V2Navigation;
