import { useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/chat/Avatar";
import { OutboxCard } from "@/components/offline/OutboxCard";
import { CoffeeArt } from "@/components/ui/BrandBanner";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  ApiError,
  getChatSummary,
  getMyWallet,
  getStaffHome,
  showMyWallet,
  type GetMyWalletOutput,
  type GetStaffHomeOutput,
} from "@/lib/api.gen";
import { clearApprovals } from "@/lib/approvals-store";
import { ugandaTime, ugx } from "@/lib/format";
import { isOffline } from "@/lib/offline/saved";
import { giftWorkText } from "@/lib/gift-form";
import { readable } from "@/lib/layout";
import { useNoticeCount } from "@/lib/notice-count";
import { LessonsCard } from "@/components/home/LessonsCard";
import { RepaymentRequestCard } from "@/components/home/RepaymentRequestCard";
import { useNotificationPermission } from "@/lib/os/notifications";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { sampleDataOn, sampleHome, sampleNotices, sampleUnread, sampleWallet } from "@/lib/sample-data";
import { useStaffSession, type Staff } from "@/lib/staff-session";
import { symbolProps } from "@/lib/symbols";
import { brand, space, useThemeColors } from "@/lib/theme";

type Transaction = GetMyWalletOutput["transactions"][number];

type HomeState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: GetStaffHomeOutput };
type WalletState =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "shown"; data: GetMyWalletOutput; feeCharged: number };

function problem(error: unknown, what: string): string {
  if (error instanceof BackendUnavailableError)
    return "Your records are not available in this preview.";
  return `We could not load ${what}. Check your connection and try again.`;
}

function SectionTitle({
  children,
  detail,
}: {
  children: string;
  detail?: string;
}) {
  return (
    <View className="mb-stack mt-group flex-row items-baseline justify-between">
      <Text
        accessibilityRole="header"
        className="flex-1 font-body-semibold text-lg"
      >
        {children}
      </Text>
      {detail ? <Text variant="caption">{detail}</Text> : null}
    </View>
  );
}

/** One of the home page's shortcuts: an icon, a name and one line on what is behind it. */
function Shortcut(props: {
  icon: Parameters<typeof symbolProps>[0];
  label: string;
  detail: string;
  accessibilityLabel?: string;
  badge?: number;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      onPress={props.onPress}
      style={{ flexGrow: 1, flexBasis: "45%" }}
      className="min-h-[104px] rounded-card bg-card p-inset active:opacity-70"
    >
      <View className="flex-row items-center justify-between">
        <SymbolView
          {...symbolProps(props.icon)}
          size={24}
          tintColor={colors.primary}
        />
        {props.badge ? (
          <View className="min-w-[24px] items-center rounded-full bg-primary px-2 py-[2px]">
            <Text className="text-xs font-body-semibold text-primary-foreground">
              {props.badge > 99 ? "99+" : props.badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text className="mt-item font-body-semibold">{props.label}</Text>
      <Text variant="caption" className="mt-inline">
        {props.detail}
      </Text>
    </Pressable>
  );
}

function Skeleton({ rows }: { rows: number }) {
  return (
    <View accessibilityLabel="Loading" className="gap-stack">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} className="min-h-[56px] rounded-card bg-muted" />
      ))}
    </View>
  );
}

export function StaffHome({
  staff,
  deviceApproved,
}: {
  staff: Staff;
  deviceApproved: boolean;
}) {
  const { signOut, retry: recheckSession } = useStaffSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const [home, setHome] = useState<HomeState>({ kind: "loading" });
  const [wallet, setWallet] = useState<WalletState>({ kind: "hidden" });
  const [refreshing, setRefreshing] = useState(false);
  const [unread, setUnread] = useState(0);
  const liveNotices = useNoticeCount();
  const sample = sampleDataOn();
  const notices = sample ? sampleNotices : liveNotices;
  const walletRef = useRef(wallet);
  walletRef.current = wallet;
  const notifications = useNotificationPermission();
  const firstName = staff.name.trim().split(/\s+/)[0] ?? staff.name;

  // An account disabled or signed out elsewhere is sent back through the sign-in checks.
  const refused = useCallback(
    (error: unknown) => {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        void recheckSession();
        return true;
      }
      return false;
    },
    [recheckSession],
  );

  const loadHome = useCallback(
    async (quiet: boolean) => {
      if (!quiet) setHome({ kind: "loading" });
      try {
        setHome({ kind: "ready", data: sampleDataOn() ? sampleHome() : await getStaffHome() });
      } catch (error) {
        if (refused(error)) return;
        // A background refresh that fails keeps what is already on screen.
        if (!quiet)
          setHome({
            kind: "error",
            message: isOffline(error)
              ? "No connection. Approvals, requests and your wallet need one. Store, Quality, Sales and Inventory still open from Departments with what this phone saved, and new entries are kept until they can be sent."
              : problem(error, "your approvals and requests"),
          });
      }
    },
    [refused],
  );

  // Refreshes a balance that is already showing; never runs another balance check.
  const refreshWallet = useCallback(async () => {
    const current = walletRef.current;
    if (current.kind !== "shown" || sampleDataOn()) return;
    try {
      setWallet({
        kind: "shown",
        data: await getMyWallet(),
        feeCharged: current.feeCharged,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403)
        setWallet({ kind: "hidden" });
    }
  }, []);

  const showWallet = useCallback(async () => {
    if (walletRef.current.kind === "loading") return;
    setWallet({ kind: "loading" });
    try {
      const data = sampleDataOn() ? sampleWallet() : await showMyWallet();
      setWallet({ kind: "shown", data, feeCharged: data.feeCharged });
      void loadHome(true);
    } catch (error) {
      if (refused(error)) return;
      setWallet({ kind: "error", message: problem(error, "your wallet") });
    }
  }, [loadHome, refused]);

  useEffect(() => {
    // A different person may have signed in on this phone: never show them the last person's list.
    clearApprovals();
    void loadHome(false);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void loadHome(true);
      void refreshWallet();
    });
    return () => subscription.remove();
  }, [loadHome, refreshWallet]);

  // Unread messages are counted each time the home screen comes forward; a failed count keeps the last one.
  const loadUnread = useCallback(async () => {
    try {
      setUnread(sampleDataOn() ? sampleUnread : (await getChatSummary()).unread);
    } catch {
      // The Messages screen itself says when messages cannot be read.
    }
  }, []);

  // Coming back from the approvals screens, the counts are read again.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (visited.current) void loadHome(true);
      visited.current = true;
      void loadUnread();
    }, [loadHome, loadUnread]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadHome(true), refreshWallet(), loadUnread()]);
    setRefreshing(false);
  }, [loadHome, loadUnread, refreshWallet]);

  const data = home.kind === "ready" ? home.data : null;
  const nextFee = data?.balanceCheck.nextFee ?? null;
  const waiting = data
    ? data.approvalQueues.reduce((sum, queue) => sum + queue.count, 0)
    : 0;
  const transactions: Transaction[] =
    wallet.kind === "shown" ? wallet.data.transactions : [];

  const header = (
    <View>
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text variant="caption">
            {staff.department || "Great Agro Coffee"}
          </Text>
          <Text
            accessibilityRole="header"
            className="mt-inline font-display text-foreground"
            style={{ fontSize: 32, lineHeight: 38 }}
          >
            Hello, {firstName}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="My profile and photo"
          onPress={() => router.push("/settings")}
          className="active:opacity-70"
        >
          <Avatar
            name={staff.name}
            photo={data?.staff.photo ?? null}
            size={56}
          />
        </Pressable>
      </View>

      {!sample && !staff.viewOnly ? <OutboxCard className="mt-item" /> : null}

      {!sample ? (
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search or ask a question"
          onPress={() => router.push("/assistant")}
          className="mt-item min-h-[52px] flex-row items-center gap-item rounded-card bg-card px-inset active:bg-secondary"
        >
          <SymbolView {...symbolProps("magnifyingglass")} size={20} tintColor={colors.mutedForeground} />
          <Text className="flex-1 text-muted-foreground">Search or ask a question</Text>
          <SymbolView {...symbolProps("sparkles")} size={18} tintColor={colors.primary} />
        </Pressable>
      ) : null}

      {!deviceApproved ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">
            This phone is waiting for approval
          </Text>
          <Text variant="caption" className="mt-inline">
            Open the link in the email we sent you, or ask an administrator to
            approve it. Until then you will be asked for a code each time you
            sign in.
          </Text>
        </View>
      ) : null}
      {data && waiting > 0 ? (
        <>
          <SectionTitle detail={`${waiting} waiting`}>
            Waiting for your approval
          </SectionTitle>
          <View className="rounded-card bg-card px-inset">
            {data.approvalQueues
              .filter((queue) => queue.count > 0)
              .map((queue, index) => (
                <View
                  key={queue.key}
                  className={`min-h-[52px] flex-row items-center gap-item py-item ${index > 0 ? "border-t-hairline border-border" : ""}`}
                >
                  <Text className="flex-1">{queue.label}</Text>
                  <View className="min-w-[32px] items-center rounded-control bg-primary px-2 py-1">
                    <Text className="font-body-semibold text-sm text-primary-foreground">
                      {queue.count}
                    </Text>
                  </View>
                </View>
              ))}
          </View>
          <Button
            className="mt-item min-h-[48px]"
            onPress={() => router.push("/approvals")}
          >
            Review requests
          </Button>
        </>
      ) : null}

      <View className="mt-group overflow-hidden rounded-hero border border-brand-gold/30 bg-brand-emerald p-margin">
        <CoffeeArt />
        <Text className="text-sm text-brand-gold">Wallet balance</Text>
        {wallet.kind === "shown" ? (
          <>
            <Text
              accessibilityLabel={`Wallet balance ${ugx(wallet.data.balance)}`}
              className="mt-inline font-display text-brand-cream"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              {ugx(wallet.data.balance)}
            </Text>
            <Text className="mt-stack text-sm text-brand-cream/80">
              Available {ugx(wallet.data.available)}
              {wallet.data.pendingWithdrawals > 0
                ? ` · ${ugx(wallet.data.pendingWithdrawals)} held for withdrawals`
                : ""}
            </Text>
            {wallet.feeCharged > 0 ? (
              <Text className="mt-inline text-sm text-brand-cream/80">
                A balance-check fee of {ugx(wallet.feeCharged)} was taken for
                this look.
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setWallet({ kind: "hidden" })}
              className="mt-item min-h-[44px] items-center justify-center self-start rounded-control bg-brand-cream/10 px-4 active:bg-brand-cream/20"
            >
              <Text className="font-body-medium text-brand-cream">
                Hide balance
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text
              accessibilityLabel="Balance hidden"
              className="mt-inline font-display text-brand-cream"
              style={{ fontSize: 36, lineHeight: 44 }}
            >
              UGX ••••••
            </Text>
            <Text className="mt-stack text-sm text-brand-cream/80">
              {wallet.kind === "error"
                ? wallet.message
                : nextFee === null
                  ? "Your balance stays hidden until you ask to see it."
                  : nextFee > 0
                    ? `You have already looked today. This look costs ${ugx(nextFee)} from your wallet.`
                    : "Looking at your balance is free."}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Show balance"
              disabled={wallet.kind === "loading"}
              onPress={() => void showWallet()}
              className="mt-item min-h-[48px] items-center justify-center rounded-control bg-brand-gold px-4 active:bg-brand-gold/85"
            >
              {wallet.kind === "loading" ? (
                <ActivityIndicator color={brand.deep} />
              ) : (
                <Text className="font-body-semibold text-brand-deep">
                  {nextFee !== null && nextFee > 0
                    ? `Show balance · ${ugx(nextFee)}`
                    : "Show balance"}
                </Text>
              )}
            </Pressable>
          </>
        )}
      </View>

      <SectionTitle>Shortcuts</SectionTitle>
      <View className="flex-row flex-wrap gap-item">
        <Shortcut
          icon="message"
          label="Messages and calls"
          accessibilityLabel={
            unread > 0
              ? `Messages and calls, ${unread} unread`
              : "Messages and calls"
          }
          detail={unread > 0 ? `${unread} unread` : "Chat, voice and video"}
          badge={unread}
          onPress={() => router.push("/messages")}
        />
        <Shortcut
          icon="bell"
          label="Notifications"
          accessibilityLabel={
            notices > 0 ? `Notifications, ${notices} not read` : "Notifications"
          }
          detail={notices > 0 ? `${notices} not read` : "Announcements and notices"}
          badge={notices}
          onPress={() => router.push("/notifications")}
        />
        <Shortcut
          icon="square.grid.2x2"
          label="Departments"
          detail="Every page you can open"
          onPress={() => router.push("/departments")}
        />
        {data && data.approvalQueues.length > 0 ? (
          <Shortcut
            icon="checklist"
            label="Approvals"
            accessibilityLabel={
              waiting > 0 ? `Approvals, ${waiting} waiting` : "Approvals"
            }
            detail={
              waiting > 0 ? `${waiting} waiting for you` : "Nothing is waiting"
            }
            badge={waiting}
            onPress={() => router.push("/approvals")}
          />
        ) : null}
      </View>

      {!sample && staff.onboarding === "approved" ? <LessonsCard /> : null}
      {!sample ? <RepaymentRequestCard /> : null}

      {data?.christmasGifts ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">
            Christmas gifts and vouchers
          </Text>
          <Text variant="caption" className="mt-inline">
            {giftWorkText(data.christmasGifts)}
          </Text>
          <Button
            className="mt-item min-h-[48px]"
            onPress={() => router.push("/christmas-gifts")}
          >
            Open Christmas Gifts
          </Button>
        </View>
      ) : null}

      {home.kind === "loading" ? (
        <View className="mt-group">
          <Skeleton rows={3} />
        </View>
      ) : null}

      {home.kind === "error" ? (
        <View className="mt-group rounded-card bg-card p-inset">
          <Text>{home.message}</Text>
          <Button className="mt-item" onPress={() => void loadHome(false)}>
            Try again
          </Button>
        </View>
      ) : null}

      {/* Everyone is asked, not only approvers: a phone that may not alert cannot ring for a call. */}
      {!sample && Platform.OS !== "web" && notifications.state === "undetermined" ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">Let this phone ring</Text>
          <Text variant="caption" className="mt-inline">
            Allow notifications so calls, messages and waiting requests ring
            this phone while you are in another app or it is locked.
          </Text>
          <Button
            variant="tinted"
            className="mt-item min-h-[48px]"
            onPress={() => void notifications.ask()}
          >
            Allow notifications
          </Button>
        </View>
      ) : null}
      {!sample && Platform.OS !== "web" && notifications.state === "denied" ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="font-body-semibold">This phone cannot ring</Text>
          <Text variant="caption" className="mt-inline">
            Notifications for this app are off in your phone settings, so
            colleagues who call are told you are offline when you are not in
            the app.
          </Text>
          <Button
            variant="tinted"
            className="mt-item min-h-[48px]"
            onPress={() => void notifications.openSettings()}
          >
            Open phone settings
          </Button>
        </View>
      ) : null}

      {data ? (
        <>
          <SectionTitle>Your requests in progress</SectionTitle>
          <View className="rounded-card bg-card px-inset">
            {data.myRequests.length === 0 ? (
              <Text variant="caption" className="py-inset">
                You have no requests waiting for approval.
              </Text>
            ) : (
              data.myRequests.map((request, index) => {
                const row = (
                  <>
                    <View className="flex-1">
                      <Text numberOfLines={2}>{request.title}</Text>
                      <Text variant="caption" className="mt-inline">
                        {request.stage} · {ugandaTime(request.createdAt)}
                      </Text>
                    </View>
                    {request.amount !== null ? <Text className="font-body-medium">{ugx(request.amount)}</Text> : null}
                  </>
                );
                const line = `flex-row items-center gap-item py-item ${index > 0 ? "border-t-hairline border-border" : ""}`;
                // A withdrawal opens its approval stages.
                return request.withdrawal ? (
                  <Pressable
                    key={request.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${request.title}, ${request.stage}. See its stages`}
                    onPress={() => router.push("/withdrawal-progress")}
                    className={`min-h-[44px] active:opacity-70 ${line}`}
                  >
                    {row}
                    <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} />
                  </Pressable>
                ) : (
                  <View key={request.id} className={line}>
                    {row}
                  </View>
                );
              })
            )}
          </View>
        </>
      ) : null}

      <SectionTitle>Last 3 transactions</SectionTitle>
      {wallet.kind !== "shown" ? (
        <View className="rounded-card bg-card p-inset">
          <Text variant="caption">
            Show your balance to see your latest wallet transactions.
          </Text>
        </View>
      ) : transactions.length === 0 ? (
        <View className="rounded-card bg-card p-inset">
          <Text variant="caption">No wallet transactions yet.</Text>
        </View>
      ) : null}
    </View>
  );

  const footer = (
    <View className="mt-group">
      <Text variant="caption" className="mb-item">
        Signed in as {staff.email}
      </Text>
      <Button variant="tinted" onPress={() => void signOut()}>
        Sign out
      </Button>
      <Text variant="caption" className="mt-group text-center">
        Great Agro Coffee
      </Text>
      <Text variant="caption" className="mt-inline text-center">
        A member of YEDA COFFEE COMPANY LIMITED
      </Text>
    </View>
  );

  return (
    <View className="flex-1 bg-background">
      <FlatList
        data={transactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={[
          readable,
          {
            paddingTop: insets.top + space.margin,
            paddingBottom: insets.bottom + space.group,
            paddingLeft: insets.left + space.margin,
            paddingRight: insets.right + space.margin,
          },
        ]}
        renderItem={({ item, index }) => {
          const credit = item.amount >= 0;
          const last = index === transactions.length - 1;
          return (
            <View
              className={`flex-row items-center gap-item bg-card px-inset py-item ${index === 0 ? "rounded-t-card" : "border-t-hairline border-border"} ${last ? "rounded-b-card" : ""}`}
            >
              <View className="flex-1">
                <Text numberOfLines={2}>{item.title}</Text>
                <Text variant="caption" className="mt-inline">
                  {ugandaTime(item.createdAt)}
                </Text>
              </View>
              <Text
                className={`font-body-semibold ${credit ? "text-primary" : "text-destructive"}`}
              >
                {credit ? "+" : "−"}
                {ugx(Math.abs(item.amount)).replace("UGX ", "")}
              </Text>
            </View>
          );
        }}
      />
    </View>
  );
}
