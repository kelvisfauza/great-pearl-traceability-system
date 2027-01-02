import { Link, useLocation } from "@/lib/router-compat";
import { 
  Coffee,
  Users,
  Package,
  TrendingUp,
  Shield,
  FileText,
  Settings,
  Truck,
  BarChart3,
  DollarSign,
  ClipboardCheck,
  MapPin,
  LineChart,
  LogOut,
  UserCheck,
  Megaphone,
  ArrowRight,
  FileCheck,
  ChevronDown,
  PanelLeftClose,
  PanelLeft,
  CheckSquare,
  BookMarked,
  Banknote,
  Wallet,
  TrendingDown,
  HardDrive,
  CalendarDays,
  FileSpreadsheet,
  ClipboardList
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { isTraineeRole, isTraineeRouteAllowed } from "@/lib/trainee";
import { useRoleBasedData } from "@/hooks/useRoleBasedData";
import { useNavigationActionCounts } from "@/hooks/useNavigationActionCounts";
import NavigationActionBadge from "@/components/NavigationActionBadge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SignedAvatarImage } from "@/components/ui/signed-avatar-image";
import { useState } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface AppSidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

const AppSidebar = ({ isCollapsed, onToggle }: AppSidebarProps) => {
  const location = useLocation();
  const { signOut, employee, hasPermission, isAdmin } = useAuth();
  const roleData = useRoleBasedData();
  const [openSections, setOpenSections] = useState<string[]>(["Operations", "Management", "System", "Admin"]);
  const [openGroups, setOpenGroups] = useState<string[]>(["/procurement", "/human-resources", "/reports", "/data-analyst"]);

  const navigationItems = [
    {
      title: "Operations", 
      items: [
        { name: "Dashboard", icon: BarChart3, path: "/", permission: "Dashboard" },
        { name: "My Vault", icon: Wallet, path: "/vault", permission: null },
        { name: "Quality Control", icon: ClipboardCheck, path: "/quality-control", permission: "Quality Control" },
        { name: "Store Management", icon: Shield, path: "/store", permission: "Store Management" },
        { name: "Sampling Orders", icon: ClipboardList, path: "/quality-control?tab=sampling-orders", permission: "Store Management" },
        { name: "EUDR Documentation", icon: FileText, path: "/eudr-documentation", permission: "EUDR Documentation" },
        { name: "Milling", icon: Coffee, path: "/milling", permission: "Milling" },
        { name: "Procurement", icon: Package, path: "/procurement", permission: "Procurement", children: [
          { name: "Procurement Review", icon: ClipboardCheck, path: "/procurement-review" },
          { name: "Payment Tracker", icon: ClipboardCheck, path: "/payment-tracker" },
        ] },
        { name: "Inventory", icon: Package, path: "/inventory", permission: "Inventory" },
        { name: "Field Operations", icon: MapPin, path: "/field-operations", permission: "Field Operations" },
      ]
    },
    {
      title: "Management",
      items: [
        { name: "Approvals", icon: CheckSquare, path: "/approvals", permission: null, requiresAdmin: true },
        { name: "Treasury Pool", icon: Wallet, path: "/admin/treasury", permission: null, requiresAdmin: true },
        { name: "User Statement", icon: FileText, path: "/admin/user-statement", permission: null, requiresAdmin: true },
        { name: "Suppliers", icon: UserCheck, path: "/suppliers", permission: null },
        { name: "Communications", icon: Megaphone, path: "/communications", permission: null, requiresAdmin: true },
        { name: "Contact Chats", icon: Megaphone, path: "/admin/contact-chats", permission: null, requiresAdmin: true },
        { name: "Sales & Marketing", icon: TrendingUp, path: "/sales-marketing", permission: "Sales Marketing" },
       { name: "Finance", icon: Banknote, path: "/finance", permission: "Finance" },
        { name: "Lunch Allowances", icon: Banknote, path: "/admin/lunch-allowances", permission: "Finance" },
        { name: "Company Forms", icon: DollarSign, path: "/my-expenses", permission: null },
        { name: "Apply for Leave", icon: CalendarDays, path: "/apply-leave", permission: null },
        { name: "Quick Loans", icon: Banknote, path: "/quick-loans", permission: null, requiresAdmin: true },
        { name: "Human Resources", icon: Users, path: "/human-resources", permission: "Human Resources", children: [
          { name: "Leave Requests", icon: CalendarDays, path: "/admin/leave-requests", requiresAdmin: true },
        ] },
        { name: "Trade", icon: LineChart, path: "/data-analyst", permission: "Data Analysis", children: [
          { name: "Coffee Bookings", icon: BookMarked, path: "/coffee-bookings", requiresAdmin: true },
        ] },
        { name: "IT Department", icon: Settings, path: "/it-department", permission: "IT Management" },
      ]
    },
    {
      title: "System",
      items: [
        { name: "My Daily Reports", icon: FileCheck, path: "/user-daily-reports", permission: null },
        { name: "Reports", icon: FileText, path: "/reports", permission: "Reports", children: [
          { name: "Excel Reports", icon: FileSpreadsheet, path: "/admin/excel-reports", requiresAdmin: true },
        ] },
        { name: "Operational Reports", icon: FileText, path: "/operational-reports", permission: "Operational Reports" },
        { name: "Document Manager", icon: HardDrive, path: "/admin/documents", permission: null, requiresAdmin: true },
        { name: "Microsoft 365", icon: Users, path: "/admin/microsoft-365", permission: null, requiresAdmin: true },
        { name: "Settings", icon: Settings, path: "/settings", permission: null },
        { name: "Logistics", icon: Truck, path: "/logistics", permission: "Logistics" },
      ]
    },
    {
      title: "Admin",
      items: [
        { name: "Excel Work Rewards", icon: FileText, path: "/excel-loyalty", permission: null, requiresAdmin: true },
        { name: "Budget Wallet", icon: Wallet, path: "/budget-wallet", permission: null },
        { name: "Budget Management", icon: Wallet, path: "/admin/budget-management", permission: null, requiresAdmin: true },
      ]
    }
  ];

  const getFilteredNavigationItems = () => {
    if (!employee) {
      return [{
        title: "Operations",
        items: [{ name: "Dashboard", icon: BarChart3, path: "/", permission: null, children: [] as any[] }]
      }];
    }
    
    // Trainee (intern) accounts only see the seven training departments
    if (isTraineeRole(employee?.role)) {
      return navigationItems.map(section => ({
        ...section,
        items: section.items.filter((item: any) =>
          !item.requiresAdmin && isTraineeRouteAllowed(item.path)
        ).map((item: any) => ({ ...item, children: item.children?.filter((child: any) =>
          !child.requiresAdmin && isTraineeRouteAllowed(child.path) && child.path !== '/procurement-review'
        ) }))
      })).filter(section => section.items.length > 0);
    }

    return navigationItems.map(section => ({
      ...section,
      items: section.items.filter((item: any) => {
        // Check for admin requirement
        if (item.requiresAdmin) {
          return isAdmin();
        }
        // If no permission required, show to everyone
        if (!item.permission) return true;
        // If user is admin, show everything
        if (isAdmin()) return true;
        return hasPermission(item.permission);
      }).map((item: any) => ({ ...item, children: item.children?.filter((child: any) =>
        !child.requiresAdmin || isAdmin()
      ) }))
    })).filter(section => section.items.length > 0);
  };

  const filteredNavigationItems = getFilteredNavigationItems();
  const actionCount = useNavigationActionCounts(filteredNavigationItems.flatMap(section => section.items.flatMap((item: any) => [item.path, ...(item.children || []).map((child: any) => child.path)])));

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const toggleSection = (title: string) => {
    setOpenSections(prev => 
      prev.includes(title) 
        ? prev.filter(s => s !== title)
        : [...prev, title]
    );
  };

  return (
    <aside data-sidebar="true"
      className={cn(
        "h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-300 ease-in-out",
        isCollapsed ? "w-16" : "w-64"
      )}
    >
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border">
        {!isCollapsed ? (
          <div className="flex items-center gap-3">
            <img 
              src="/lovable-uploads/great-agro-coffee-logo.png" 
              alt="Great Agro Coffee" 
              className="w-8 h-8 rounded-lg object-contain"
            />
            <span className="font-semibold text-sidebar-foreground text-sm">Great Agro Coffee</span>
          </div>
        ) : (
          <img 
            src="/lovable-uploads/great-agro-coffee-logo.png" 
            alt="Great Agro Coffee" 
            className="w-8 h-8 rounded-lg object-contain mx-auto"
          />
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggle}
          className="h-8 w-8 text-sidebar-foreground/70 hover:text-sidebar-foreground"
        >
          {isCollapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </Button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {filteredNavigationItems.map((section) => (
          <Collapsible
            key={section.title}
            open={!isCollapsed && openSections.includes(section.title)}
            onOpenChange={() => !isCollapsed && toggleSection(section.title)}
          >
            {!isCollapsed && (
              <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 text-xs font-medium text-sidebar-foreground/60 uppercase tracking-wider hover:text-sidebar-foreground/80 transition-colors">
                {section.title}
                <ChevronDown 
                  className={cn(
                    "h-3 w-3 transition-transform",
                    openSections.includes(section.title) && "rotate-180"
                  )} 
                />
              </CollapsibleTrigger>
            )}
            
            <CollapsibleContent className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = location.pathname === item.path || item.children?.some((child: any) => location.pathname === child.path);
                return (
                  <div key={item.path}>
                  <div className="flex items-center">
                  <Link
                    to={item.path}
                    className={cn(
                      "flex flex-1 min-w-0 items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all",
                      isActive 
                        ? "bg-primary text-primary-foreground font-medium" 
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                      isCollapsed && "justify-center px-2"
                    )}
                    title={isCollapsed ? item.name : undefined}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    {!isCollapsed && (
                      <span className="flex-1 min-w-0 flex items-center justify-between gap-2">
                        <span className="min-w-0 break-words">{item.name}</span>
                        <NavigationActionBadge state={actionCount(item.path)} />
                      </span>
                    )}
                  </Link>
                  {!isCollapsed && item.children?.length > 0 && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Toggle ${item.name} links`} aria-expanded={openGroups.includes(item.path)} onClick={() => setOpenGroups(prev => prev.includes(item.path) ? prev.filter(path => path !== item.path) : [...prev, item.path])}>
                      <ChevronDown className={cn("h-4 w-4 transition-transform", openGroups.includes(item.path) && "rotate-180")} />
                    </Button>
                  )}
                  </div>
                  {!isCollapsed && openGroups.includes(item.path) && item.children?.map((child: any) => (
                    <Link key={child.path} to={child.path} className={cn("flex items-center gap-3 ml-6 px-3 py-2 rounded-md text-sm", location.pathname === child.path ? "bg-primary text-primary-foreground font-medium" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground")}>
                      <child.icon className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-words">{child.name}</span><NavigationActionBadge state={actionCount(child.path)} />
                    </Link>
                  ))}
                  </div>
                );
              })}
            </CollapsibleContent>

            {/* Show icons only when collapsed */}
            {isCollapsed && section.items.flatMap((item: any) => [item, ...(item.children || [])]).map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    "flex items-center justify-center p-2.5 rounded-lg transition-all my-0.5 relative",
                    isActive 
                      ? "bg-primary text-primary-foreground" 
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  )}
                  title={item.name}
                >
                  <item.icon className="h-4 w-4" />
                  <NavigationActionBadge state={actionCount(item.path)} compact />
                </Link>
              );
            })}
          </Collapsible>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-sidebar-border space-y-2">
      {employee && (
          <div className={cn("flex items-center gap-3 px-2 py-2", isCollapsed && "justify-center")}>
            <div className="relative shrink-0">
              <Avatar className="h-9 w-9 border-2 border-primary/20">
                <SignedAvatarImage src={employee.avatar_url!} alt={employee.name} />
                <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
                  {employee.name?.split(' ').map(n => n[0]).join('').slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-500 border-2 border-sidebar" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-medium text-sidebar-foreground truncate">{employee.name}</p>
                {employee.employee_id && (
                  <p className="text-xs font-semibold text-primary truncate">{employee.employee_id}</p>
                )}
                <p className="text-xs text-sidebar-foreground/60 truncate">{employee.role} • {employee.department}</p>
              </div>
            )}
          </div>
        )}
        
        <Link
          to="/v2"
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-primary hover:bg-primary/10 transition-colors",
            isCollapsed && "justify-center px-2"
          )}
          title={isCollapsed ? "Switch to V2" : undefined}
        >
          <ArrowRight className="h-4 w-4" />
          {!isCollapsed && <span>Switch to V2</span>}
        </Link>

        <Link
          to="/v3"
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-primary hover:bg-primary/10 transition-colors",
            isCollapsed && "justify-center px-2"
          )}
          title={isCollapsed ? "Switch to V3 (Export Site)" : undefined}
        >
          <ArrowRight className="h-4 w-4" />
          {!isCollapsed && <span>Switch to V3 (Export)</span>}
        </Link>
        
        <button
          onClick={handleLogout}
          className={cn(
            "flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-destructive hover:bg-destructive/10 transition-colors w-full",
            isCollapsed && "justify-center px-2"
          )}
          title={isCollapsed ? "Sign Out" : undefined}
        >
          <LogOut className="h-4 w-4" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
