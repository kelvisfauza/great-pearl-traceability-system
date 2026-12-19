import Layout from '@/components/Layout';
import ChristmasGiftAwards from '@/components/ChristmasGiftAwards';

/** Christmas gifts and the saved vouchers on a page of their own, so approvers reach them from the menu and the approval desk. */
export default function ChristmasGifts() {
  return (
    <Layout title="Christmas Gifts" subtitle="2026 performance gifts and saved vouchers">
      <ChristmasGiftAwards />
    </Layout>
  );
}
