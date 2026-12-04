import { useQuery } from "@tanstack/react-query";
import Layout from "@/components/Layout";
import StorePurchasesReport from "@/components/reports/StorePurchasesReport";
import InventoryBatchesReport from "@/components/reports/InventoryBatchesReport";
import QualityAssessmentReports from "@/components/quality/QualityAssessmentReports";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const loadAssessments = async () => {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from("quality_assessments").select("*")
      .order("date_assessed", { ascending: false }).order("id").range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
};

const OperationalReports = () => {
  const assessments = useQuery({ queryKey: ["operational-reports", "quality-assessments"], queryFn: loadAssessments });
  return (
    <Layout title="Operational Reports" subtitle="View, save and print Store, Inventory and Quality reports">
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">Read-only access: these reports cannot create, change, approve or delete records.</p>
        <StorePurchasesReport />
        <InventoryBatchesReport />
        {assessments.isLoading && <p className="text-sm text-muted-foreground">Loading quality assessments…</p>}
        {assessments.error && <div role="alert" className="flex items-center gap-3 text-sm text-destructive">Quality assessments could not be loaded.<Button size="sm" variant="outline" onClick={() => assessments.refetch()}>Retry</Button></div>}
        {assessments.data && <QualityAssessmentReports assessments={assessments.data} />}
      </div>
    </Layout>
  );
};

export default OperationalReports;
