import { Redirect } from "expo-router";

// Calls now live beside the chats in Messages; an old link here opens that list.
export default function CallsScreen() {
  return <Redirect href={{ pathname: "/messages", params: { tab: "calls" } }} />;
}
