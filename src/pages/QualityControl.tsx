import { useSearchParams } from "@/lib/router-compat";
import { SystemAnalysisFormButton } from '@/components/quality/SystemAnalysisFormButton';
import OverdueAssessmentsBar from "@/components/quality/OverdueAssessmentsBar";
import QualityAnalysisPostings from "@/components/quality/QualityAnalysisPostings";
import { useQualityPostingCounts } from "@/components/quality/useQualityPostingCounts";
import { daysPending, isOverdue } from "@/utils/overdueAssessments";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import SamplingOrderMatch, { type SamplingOrderLite } from "@/components/quality/SamplingOrderMatch";
import AssessmentHistoryTab from "@/components/v2/quality/tabs/AssessmentHistoryTab";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Scale, 
  Droplets, 
  AlertTriangle,
  FileText,
  TrendingUp,
  Eye,
  Send,
  FileDown,
  Edit,
  Printer,
  CheckCircle,
  RefreshCw,
  Loader2,
  Calculator,
  Edit3,
  Search
} from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { useQualityControl } from "@/hooks/useQualityControl";
import { useWorkflowTracking } from "@/hooks/useWorkflowTracking";
import { usePrices } from "@/contexts/PriceContext";
import TodayPricesPrintCard from "@/components/v2/quality/TodayPricesPrintCard";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useQualityRole } from '@/hooks/useQualityRole';
import QualityApprovalsTab from '@/components/v2/quality/tabs/QualityApprovalsTab';
import { useRoleBasedAccess } from "@/hooks/useRoleBasedAccess";
import { useSearchHighlight } from "@/hooks/useSearchHighlight";
import GRNPrintModal from "@/components/quality/GRNPrintModal";
import { openBulkGRNPrintWindow, GRNData } from "@/utils/bulkGRNPrint";
import ArabicaPriceCalculator from "@/components/milling/ArabicaPriceCalculator";
import RobustaPriceCalculator from "@/components/quality/RobustaPriceCalculator";
import { isRobustaCoffee } from "@/lib/assessmentPayload";
import QualityPriceCalculator from "@/components/quality/QualityPriceCalculator";
import QuickAnalysesList from "@/components/quality/QuickAnalysesList";
import QualityAnalysisFilesTab from "@/components/v2/quality/tabs/QualityAnalysisFilesTab";
import SamplingOrdersTab from "@/components/v2/quality/tabs/SamplingOrdersTab";
import QualityOverviewTab from "@/components/v2/quality/tabs/QualityOverviewTab";
import ReEvaluationTab from "@/components/v2/quality/tabs/ReEvaluationTab";
import CalibrationTab from "@/components/v2/quality/tabs/CalibrationTab";
import DefectLibraryTab from "@/components/v2/quality/tabs/DefectLibraryTab";
import SupplierAnalyticsTab from "@/components/v2/quality/tabs/SupplierAnalyticsTab";
import WarehouseMonitoringTab from "@/components/v2/quality/tabs/WarehouseMonitoringTab";
import DispatchMonitoringTab from "@/components/v2/quality/tabs/DispatchMonitoringTab";
import RecommendationsTab from "@/components/v2/quality/tabs/RecommendationsTab";
import TrainingTab from "@/components/v2/quality/tabs/TrainingTab";
import DailyChecklistTab from "@/components/v2/quality/tabs/DailyChecklistTab";
import PerformanceTab from "@/components/v2/quality/tabs/PerformanceTab";
import QualityAnalysisFormDownload from "@/components/expenses/QualityAnalysisFormDownload";
import QualityAssessmentReports from "@/components/quality/QualityAssessmentReports";
import AdminQualityPricingReview from "@/components/admin/AdminQualityPricingReview";
import AdminRejectedLotsReview from "@/components/admin/AdminRejectedLotsReview";
import { cn } from "@/lib/utils";
import EmployeeCombobox from "@/components/quality/EmployeeCombobox";
import SavedAnalysisPicker from "@/components/quality/SavedAnalysisPicker";
import AssessmentChainDialog from "@/components/quality/AssessmentChainDialog";

const QualityControl = () => {
  const { isQualityHead, canPrintGRN } = useQualityRole();
  const postingCounts = useQualityPostingCounts();
  const {
    storeRecords,
    qualityAssessments,
    pendingRecords,
    loading,
    error,
    addQualityAssessment,
    updateQualityAssessment,
    updateStoreRecord,
    submitToFinance,
    refreshData
  } = useQualityControl();

  const { 
    modificationRequests,
    getPendingModificationRequests,
    completeModificationRequest,
    trackWorkflowStep,
    loading: workflowLoading,
    refetch: refetchWorkflow
  } = useWorkflowTracking();

  const { prices, refreshPrices } = usePrices();
  const { toast } = useToast();
  const { employee, isAdmin } = useAuth();
  const access = useRoleBasedAccess();
  const { highlightConfig, isHighlighted } = useSearchHighlight();
  const readOnly = !access.canManageQuality;
  const canAccessAdminPriceCalculator = isAdmin();
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get("tab") || "overview");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Honour ?tab= links (e.g. "Sampling Orders" from the store menu)
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) setActiveTab(tab);
  }, [searchParams]);
  
  // Switch to correct tab when searching for a record
  useEffect(() => {
    if (highlightConfig.id && highlightConfig.type) {
      // If searching for quality assessment, switch to assessments tab
      if (highlightConfig.type === 'quality') {
        setActiveTab('assessments');
      } else if (highlightConfig.type === 'batch') {
        // Check if it's pending or assessed
        const inPending = pendingRecords.some(r => r.id === highlightConfig.id);
        if (inPending) {
          setActiveTab('pending');
        } else {
          setActiveTab('assessments');
        }
      }
    }
  }, [highlightConfig.id, highlightConfig.type, pendingRecords]);

  // Auto-scroll to highlighted record
  useEffect(() => {
    if (highlightConfig.id || highlightConfig.searchTerm) {
      // Try multiple times to ensure the element is rendered
      const attemptScroll = (attempts = 0) => {
        if (attempts > 5) return;
        
        setTimeout(() => {
          // Try by ID first
          let element = document.getElementById(`row-${highlightConfig.id}`);
          
          // If not found by ID, search by batch number in searchTerm
          if (!element && highlightConfig.searchTerm) {
            const rows = document.querySelectorAll('[id^="row-"]');
            rows.forEach((row) => {
              const batchCell = row.querySelector('td:first-child');
              if (batchCell?.textContent?.includes(highlightConfig.searchTerm || '')) {
                element = row as HTMLElement;
              }
            });
          }
          
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // Add highlight class if found by search term
            if (!highlightConfig.id && highlightConfig.searchTerm) {
              element.classList.add('ring-2', 'ring-primary', 'ring-offset-2', 'bg-primary/10', 'animate-pulse-highlight');
            }
          } else {
            attemptScroll(attempts + 1);
          }
        }, 300 * (attempts + 1));
      };
      
      attemptScroll();
    }
  }, [highlightConfig.id, highlightConfig.searchTerm, activeTab]);

  const [assessmentForm, setAssessmentForm] = useState({
    // Quality parameters from calculator
    moisture: '',
    group1_defects: '',
    group2_defects: '',
    below12: '',
    pods: '',
    husks: '',
    stones: '',
    discretion: '',
    ref_price: '',
    
    // Calculated results from calculator
    fm: 0,
    actual_ott: 0,
    clean_d14: 0,
    outturn: 0,
    outturn_price: 0,
    final_price: 0,
    quality_note: '',
    reject_outturn_price: false,
    reject_final: false,
    
    // Manual override and comments
    manual_price: '',
    comments: '',
    use_manual_price: false,  // Toggle between calculator and manual price
    physical_assessment_by: '',
    form_number: '',
    analysis_file_id: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  // Sampling order linked to the delivery being priced (auto-detected by supplier)
  const [linkedSamplingOrder, setLinkedSamplingOrder] = useState<SamplingOrderLite | null>(null);

  const validateSampleReadings = (): string | null => {
    if (!linkedSamplingOrder) return null;
    const required: [string, string][] = [
      ['moisture', 'Moisture'], ['group1_defects', 'Group 1 defects'], ['group2_defects', 'Group 2 defects'],
      ['below12', 'Below 12'], ['pods', 'Pods'], ['husks', 'Husks'], ['stones', 'Stones'],
    ];
    const missing = required
      .filter(([k]) => String((assessmentForm as any)[k] ?? '').trim() === '')
      .map(([, label]) => label);
    if (missing.length) {
      return `Sampling order ${linkedSamplingOrder.order_number} is linked — fill in all readings from the sample: ${missing.join(', ')}.`;
    }
    return null;
  };
  const [selectedForBulkPrint, setSelectedForBulkPrint] = useState<string[]>([]);
  const [chainAssessment, setChainAssessment] = useState<any | null>(null);
  const [chainOpen, setChainOpen] = useState(false);
  const [grnPrintModal, setGrnPrintModal] = useState<{
    open: boolean;
    grnData: {
      grnNumber: string;
      supplierName: string;
      supplierId?: string;
      coffeeType: string;
      qualityAssessment: string;
      numberOfBags: number;
      totalKgs: number;
      unitPrice: number;
      assessedBy: string;
      createdAt: string;
      physicalAssessmentBy?: string;
      inputBy?: string;
      deliveryDate?: string;
      assessmentDate?: string;
      moisture?: number;
      group1_defects?: number;
      group2_defects?: number;
      below12?: number;
      pods?: number;
      husks?: number;
      stones?: number;
      printedBy?: string;
    } | null;
  }>({
    open: false,
    grnData: null
  });

  // Date filtering state for quality assessments
  const [selectedDate, setSelectedDate] = useState<string>('today');
  const [customDate, setCustomDate] = useState<string>('');
  
  // Search state for pending assessments
  const [pendingSearch, setPendingSearch] = useState<string>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  
  // Search state for quality assessments
  const [assessmentSearch, setAssessmentSearch] = useState<string>('');
  
  // Filter assessments by date
  const filteredAssessments = useMemo(() => {
    let filtered = qualityAssessments;

    // Apply date filter
    if (selectedDate !== 'all') {
      const today = new Date().toISOString().split('T')[0];
      let targetDate = today;
      
      if (selectedDate === 'custom' && customDate) {
        targetDate = customDate;
      }
      
      filtered = filtered.filter(assessment => {
        const assessmentDate = new Date(assessment.date_assessed || assessment.created_at).toISOString().split('T')[0];
        return assessmentDate === targetDate;
      });
    }

    // Apply search filter
    if (assessmentSearch.trim()) {
      const searchLower = assessmentSearch.toLowerCase().trim();
      filtered = filtered.filter(assessment => {
        return (
          assessment.batch_number?.toLowerCase().includes(searchLower) ||
          assessment.supplier_name?.toLowerCase().includes(searchLower) ||
          (assessment as any).supplier_code?.toLowerCase().includes(searchLower) ||
          assessment.status?.toLowerCase().includes(searchLower)
        );
      });
    }

    return filtered;
  }, [qualityAssessments, selectedDate, customDate, assessmentSearch]);

  // Filter pending records by search
  const filteredPendingRecords = useMemo(() => {
    const base = overdueOnly ? pendingRecords.filter((r: any) => isOverdue(r)) : pendingRecords;
    if (!pendingSearch.trim()) return base;
    
    const searchLower = pendingSearch.toLowerCase().trim();
    return base.filter(record => {
      const supplierMatch = record.supplier_name?.toLowerCase().includes(searchLower);
      const supplierCodeMatch = (record as any).supplier_code?.toLowerCase().includes(searchLower);
      const batchMatch = record.batch_number?.toLowerCase().includes(searchLower);
      const kgsMatch = record.kilograms?.toString().includes(searchLower);
      
      return supplierMatch || supplierCodeMatch || batchMatch || kgsMatch;
    });
  }, [pendingRecords, pendingSearch, overdueOnly]);

  // Get pending modification requests for quality department
  const pendingModificationRequests = getPendingModificationRequests('Quality');

  useEffect(() => {
    let isMounted = true;
    
    const initializeData = async () => {
      try {
        if (isMounted) {
          await refreshPrices();
          await refetchWorkflow();
        }
      } catch (error) {
        console.error('Error initializing data:', error);
      }
    };

    initializeData();
    
    return () => {
      isMounted = false;
    };
  }, []);

  const handleRefresh = async () => {
    if (isRefreshing) return; // Prevent multiple refreshes
    
    setIsRefreshing(true);
    try {
      await Promise.all([
        refreshData(),
        refetchWorkflow()
      ]);
      toast({
        title: "Success",
        description: "Data refreshed successfully"
      });
    } catch (error) {
      console.error('Error refreshing data:', error);
      toast({
        title: "Error",
        description: "Failed to refresh data",
        variant: "destructive"
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleStartAssessment = (record: any) => {
    console.log('Starting assessment for record:', record);
    if (readOnly) {
      toast({
        title: 'View-only mode',
        description: "You can't perform Quality tasks. You may view and approve only.",
        variant: 'destructive'
      });
      return;
    }
    setSelectedRecord(record);
    setLinkedSamplingOrder(null);
    setEditingAssessmentId(null);
    setAssessmentForm({
      moisture: '',
      group1_defects: '',
      group2_defects: '',
      below12: '',
      pods: '',
      husks: '',
      stones: '',
      discretion: '',
      ref_price: '',
      fm: 0,
      actual_ott: 0,
      clean_d14: 0,
      outturn: 0,
      outturn_price: 0,
      final_price: 0,
      quality_note: '',
      reject_outturn_price: false,
      reject_final: false,
      manual_price: '',
      comments: '',
      use_manual_price: false,
      physical_assessment_by: '',
      form_number: '',
      analysis_file_id: ''
    });
    setActiveTab("price-calculator");
  };

  const handleEditAssessment = async (assessment: any) => {
    if (readOnly) {
      toast({
        title: 'View-only mode',
        description: "You can't perform Quality tasks. You may view and approve only.",
        variant: 'destructive'
      });
      return;
    }

    // Find the corresponding store record locally first
    let record = storeRecords.find(r => r.id === assessment.store_record_id);
    
    // If not found locally (e.g., status changed after assessment), fetch from database
    if (!record && assessment.store_record_id) {
      try {
        const { data, error } = await supabase
          .from('coffee_records')
          .select('*')
          .eq('id', assessment.store_record_id)
          .maybeSingle();
        
        if (!error && data) {
          record = {
            id: data.id,
            supplier_name: data.supplier_name,
            coffee_type: data.coffee_type,
            bags: data.bags,
            kilograms: data.kilograms,
            batch_number: data.batch_number,
            date: data.date,
            status: data.status,
            created_at: data.created_at,
            updated_at: data.updated_at
          } as any;
        }
      } catch (err) {
        console.error('Failed to fetch coffee record for edit:', err);
      }
    }

    if (!record) {
      toast({
        title: "Error",
        description: "Cannot find the original coffee record for this assessment",
        variant: "destructive"
      });
      return;
    }

    setSelectedRecord(record);
    setEditingAssessmentId(assessment.id);
    
    // Populate form with existing assessment data
    setAssessmentForm({
      moisture: assessment.moisture?.toString() || '',
      group1_defects: assessment.group1_defects?.toString() || '',
      group2_defects: assessment.group2_defects?.toString() || '',
      below12: assessment.below12?.toString() || '',
      pods: assessment.pods?.toString() || '',
      husks: assessment.husks?.toString() || '',
      stones: assessment.stones?.toString() || '',
      discretion: assessment.discretion?.toString() || '',
      ref_price: assessment.ref_price?.toString() || '',
      fm: Number(assessment.fm) || 0,
      actual_ott: Number(assessment.actual_ott) || 0,
      clean_d14: Number(assessment.clean_d14) || 0,
      outturn: Number(assessment.outturn) || 0,
      outturn_price: Number(assessment.outturn_price) || 0,
      final_price: Number(assessment.final_price) || 0,
      quality_note: assessment.quality_note || '',
      reject_outturn_price: Boolean(assessment.reject_outturn_price),
      reject_final: Boolean(assessment.reject_final),
      manual_price: '',
      comments: assessment.comments || '',
      use_manual_price: false,
      physical_assessment_by: (assessment as any).physical_assessment_by || '',
      form_number: (assessment as any).form_number || '',
      analysis_file_id: (assessment as any).analysis_file_id || ''
    });
    
    setActiveTab("price-calculator");
    
    toast({
      title: "Edit Mode",
      description: "Editing existing assessment. Make your changes and save."
    });
  };

  const handleStartModification = async (modificationRequest: any) => {
    console.log('Starting modification for request:', modificationRequest);
    if (readOnly) {
      toast({
        title: 'View-only mode',
        description: "You can't perform Quality tasks. You may view and approve only.",
        variant: 'destructive'
      });
      return;
    }
    console.log('Available store records:', storeRecords);
    console.log('Available quality assessments:', qualityAssessments);
    
    // First, try to find the record by batch number
    let originalRecord = storeRecords.find(record => 
      record.batch_number === modificationRequest.batchNumber
    );
    
    // If not found by batch number, try by original payment ID
    if (!originalRecord) {
      originalRecord = storeRecords.find(record => 
        record.id === modificationRequest.originalPaymentId
      );
    }
    
    // If still not found, try to find by quality assessment ID
    if (!originalRecord && modificationRequest.qualityAssessmentId) {
      const qualityAssessment = qualityAssessments.find(qa => 
        qa.id === modificationRequest.qualityAssessmentId
      );
      
      if (qualityAssessment) {
        originalRecord = storeRecords.find(record => 
          record.id === qualityAssessment.store_record_id
        );
      }
    }
    
    // If still not found, refresh data and try again
    if (!originalRecord) {
      console.log('Record not found, refreshing data and trying again...');
      try {
        await refreshData();
        
        // Try searching again after refresh
        originalRecord = storeRecords.find(record => 
          record.batch_number === modificationRequest.batchNumber ||
          record.id === modificationRequest.originalPaymentId
        );
      } catch (error) {
        console.error('Error refreshing data:', error);
      }
    }
    
    if (!originalRecord) {
      console.error('Original record not found for modification request:', modificationRequest);
      console.error('Searched for batch_number:', modificationRequest.batchNumber);
      console.error('Searched for originalPaymentId:', modificationRequest.originalPaymentId);
      console.error('Available records:', storeRecords.map(r => ({ id: r.id, batch_number: r.batch_number })));
      
      toast({
        title: "Error",
        description: `Cannot find the original coffee record for batch ${modificationRequest.batchNumber || 'N/A'}. Please refresh the page and try again.`,
        variant: "destructive"
      });
      return;
    }
    
    console.log('Found original record:', originalRecord);
    
    setSelectedRecord({
      ...originalRecord,
      isModification: true,
      modificationRequestId: modificationRequest.id,
      modificationReason: modificationRequest.reason
    });
    
    setAssessmentForm({
      moisture: '',
      group1_defects: '',
      group2_defects: '',
      below12: '',
      pods: '',
      husks: '',
      stones: '',
      discretion: '',
      ref_price: '',
      fm: 0,
      actual_ott: 0,
      clean_d14: 0,
      outturn: 0,
      outturn_price: 0,
      final_price: 0,
      quality_note: '',
      reject_outturn_price: false,
      reject_final: false,
      manual_price: '',
      comments: `Modification requested due to: ${modificationRequest.reason}${modificationRequest.comments ? '. Additional notes: ' + modificationRequest.comments : ''}`,
      use_manual_price: false,
      physical_assessment_by: '',
      form_number: '',
      analysis_file_id: ''
    });
    
    setActiveTab("price-calculator");
    
    toast({
      title: "Modification Started",
      description: `Starting quality modification for batch ${originalRecord.batch_number}`,
    });
  };

  const calculateSuggestedPrice = () => {
    if (!selectedRecord) return 0;
    
    let basePrice = 0;
    const coffeeType = selectedRecord.coffee_type?.toLowerCase();
    
    if (coffeeType?.includes('arabica') || coffeeType?.includes('drugar')) {
      basePrice = prices.drugarLocal;
    } else if (coffeeType?.includes('robusta')) {
      basePrice = prices.robustaFaqLocal;
    } else {
      basePrice = prices.drugarLocal;
    }
    
    const moisture = parseFloat(assessmentForm.moisture) || 12;
    const group1 = parseFloat(assessmentForm.group1_defects) || 0;
    const group2 = parseFloat(assessmentForm.group2_defects) || 0;
    
    let adjustment = 1.0;
    
    if (moisture > 12) {
      adjustment -= (moisture - 12) * 0.02;
    } else if (moisture < 10) {
      adjustment -= (10 - moisture) * 0.03;
    }
    
    adjustment -= (group1 * 0.05);
    adjustment -= (group2 * 0.02);
    
    adjustment = Math.max(adjustment, 0.5);
    
    const suggestedPrice = Math.round(basePrice * adjustment * selectedRecord.kilograms);
    
    return suggestedPrice;
  };

  const handleSubmitAssessment = async () => {
    if (isSubmitting) return; // Prevent multiple submissions
    
    if (readOnly) {
      toast({
        title: 'View-only mode',
        description: "You can't perform Quality tasks. You may view and approve only.",
        variant: 'destructive'
      });
      return;
    }
    if (!selectedRecord) {
      toast({
        title: "Error",
        description: "No record selected for assessment",
        variant: "destructive"
      });
      return;
    }

    // Validate required fields
    if (!assessmentForm.moisture || parseFloat(assessmentForm.moisture) <= 0) {
      toast({
        title: "Validation Error",
        description: "Please enter a valid moisture percentage.",
        variant: "destructive"
      });
      return;
    }
    const sampleError = validateSampleReadings();
    if (sampleError) {
      toast({ title: "Sample readings required", description: sampleError, variant: "destructive" });
      return;
    }

    // Prioritize manual price if entered, otherwise use calculator price
    const manualPriceValue = parseFloat(assessmentForm.manual_price);
    const calculatorPrice = assessmentForm.final_price || calculateSuggestedPrice();
    
    // Use manual price if it's a valid number greater than 0, otherwise use calculator
    const finalPrice = (manualPriceValue && manualPriceValue > 0) 
      ? manualPriceValue 
      : calculatorPrice;
    
    if (finalPrice <= 0) {
      toast({
        title: "Error",
        description: "Please either enter a manual price or calculate a price using the calculator.",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Check for existing assessment to prevent duplicates (skip if editing)
      if (!editingAssessmentId) {
        const { data: existingAssessment } = await supabase
          .from('quality_assessments')
          .select('id, status')
          .eq('store_record_id', selectedRecord.id)
          .in('status', ['approved', 'pending_admin_pricing', 'submitted_to_finance', 'rejected'])
          .maybeSingle();

        if (existingAssessment) {
          toast({
            title: "Duplicate Assessment",
            description: `This lot already has a quality assessment (status: ${existingAssessment.status}). Cannot submit another.`,
            variant: "destructive"
          });
          setIsSubmitting(false);
          return;
        }
      }

      console.log(editingAssessmentId ? 'Updating quality assessment...' : 'Submitting quality assessment...');
      console.log('Selected record:', selectedRecord);
      console.log('Assessment form data:', assessmentForm);
      console.log('Manual price value:', manualPriceValue);
      console.log('Calculator price:', calculatorPrice);
      console.log('Final price chosen:', finalPrice);
      
      const assessment = {
        store_record_id: selectedRecord.id,
        batch_number: selectedRecord.batch_number || `BATCH-${Date.now()}`,
        // Quality parameters
        moisture: parseFloat(assessmentForm.moisture) || 0,
        group1_defects: parseFloat(assessmentForm.group1_defects) || 0,
        group2_defects: parseFloat(assessmentForm.group2_defects) || 0,
        below12: parseFloat(assessmentForm.below12) || 0,
        pods: parseFloat(assessmentForm.pods) || 0,
        husks: parseFloat(assessmentForm.husks) || 0,
        stones: parseFloat(assessmentForm.stones) || 0,
        discretion: parseFloat(assessmentForm.discretion) || 0,
        ref_price: parseFloat(assessmentForm.ref_price) || 0,
        // Calculated results from Arabica Price Calculator
        fm: Number(assessmentForm.fm) || 0,
        actual_ott: Number(assessmentForm.actual_ott) || 0,
        clean_d14: Number(assessmentForm.clean_d14) || 0,
        outturn: Number(assessmentForm.outturn) || 0,
        outturn_price: Number(assessmentForm.outturn_price) || 0,
        final_price: finalPrice, // Use the determined final price (calculator or manual)
        quality_note: assessmentForm.quality_note || '',
        reject_outturn_price: Boolean(assessmentForm.reject_outturn_price),
        reject_final: Boolean(assessmentForm.reject_final),
        // Final values - suggested_price stores the final price to be paid
        suggested_price: finalPrice,
        status: Boolean(assessmentForm.reject_final) ? ('rejected' as const) : ('assessed' as const),
        comments: assessmentForm.comments || '',
        date_assessed: new Date().toISOString().split('T')[0],
        assessed_by: employee?.name || employee?.email || 'Quality Controller',
        physical_assessment_by: assessmentForm.physical_assessment_by?.trim() || null,
        form_number: assessmentForm.form_number?.trim() || null,
        analysis_file_id: assessmentForm.analysis_file_id || null,
        system_assessment_by: employee?.name || employee?.email || 'Quality Controller',
        sampling_order_id: linkedSamplingOrder?.id || null,
        sampling_order_number: linkedSamplingOrder?.order_number || null,
      } as any;

      console.log('Final assessment data to submit:', assessment);
      
      let result;
      if (editingAssessmentId) {
        // Update existing assessment
        result = await updateQualityAssessment(editingAssessmentId, assessment);
        console.log('Assessment update result:', result);
      } else {
        // Create new assessment
        result = await addQualityAssessment(assessment);
        console.log('Assessment submission result:', result);
      }
      
      if (selectedRecord.isModification) {
        await completeModificationRequest(selectedRecord.modificationRequestId);
        
        await trackWorkflowStep({
          paymentId: selectedRecord.id,
          qualityAssessmentId: assessment.store_record_id,
          fromDepartment: 'Quality',
          toDepartment: 'Finance',
          action: 'modified',
          reason: 'quality_reassessment',
          comments: `Quality reassessment completed. New price: ${finalPrice}`,
          processedBy: 'Quality Controller',
          status: 'completed'
        });
      }
      
      await updateStoreRecord(selectedRecord.id, {
        status: Boolean(assessmentForm.reject_final) ? 'QUALITY_REJECTED' : 'assessed'
      });
      
      // Prepare and show GRN for printing after successful assessment
      const grnInfo = {
        grnNumber: `GRN-${selectedRecord.batch_number || `BATCH-${Date.now()}`}`,
        supplierName: selectedRecord.supplier_name || 'Unknown Supplier',
        supplierId: (selectedRecord as any).supplier_id || undefined,
        coffeeType: selectedRecord.coffee_type || 'Unknown Coffee Type',
        qualityAssessment: `Moisture: ${assessment.moisture}%, Group 1: ${assessment.group1_defects}%, Group 2: ${assessment.group2_defects}%`,
        numberOfBags: selectedRecord.bags || 0,
        totalKgs: selectedRecord.kilograms || 0,
        unitPrice: finalPrice,
        assessedBy: employee?.name || employee?.email || 'Quality Controller',
        createdAt: new Date().toISOString(),
        moisture: assessment.moisture,
        group1_defects: assessment.group1_defects,
        group2_defects: assessment.group2_defects,
        below12: assessment.below12,
        pods: assessment.pods,
        husks: assessment.husks,
        stones: assessment.stones,
        outturn: Number(assessmentForm.outturn) || undefined,
        calculatorComments: assessmentForm.quality_note || undefined,
        printedBy: employee?.name || employee?.email || 'Unknown'
      };
      
      setGrnPrintModal({
        open: true,
        grnData: grnInfo
      });
      
      setSelectedRecord(null);
      setLinkedSamplingOrder(null);
      setEditingAssessmentId(null);
      setAssessmentForm({
        moisture: '',
        group1_defects: '',
        group2_defects: '',
        below12: '',
        pods: '',
        husks: '',
        stones: '',
        discretion: '',
        ref_price: '',
        fm: 0,
        actual_ott: 0,
        clean_d14: 0,
        outturn: 0,
        outturn_price: 0,
        final_price: 0,
        quality_note: '',
        reject_outturn_price: false,
        reject_final: false,
        manual_price: '',
        comments: '',
        use_manual_price: false,
        physical_assessment_by: '',
        form_number: '',
        analysis_file_id: ''
      });
      setActiveTab("assessments");
      
      const savedRef = (result as any)?.assessment_ref || (result as any)?.data?.assessment_ref;
      toast({
        title: editingAssessmentId ? "Assessment Updated ✓" : "Assessment Saved ✓",
        description: savedRef
          ? `Reference: ${savedRef} — write this on the physical form.`
          : (editingAssessmentId ? "Quality assessment updated. Print GRN now." : "Quality assessment saved. Print GRN now.")
      });
      
    } catch (error) {
      console.error('Error submitting assessment:', error);
      toast({
        title: "Failed to Save Assessment",
        description: error instanceof Error ? error.message : (error as { message?: string })?.message || "The assessment could not be saved. Your entries have been kept; please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitToAdmin = async () => {
    if (isSubmitting || readOnly || !selectedRecord) return;

    // Validate moisture
    if (!assessmentForm.moisture || parseFloat(assessmentForm.moisture) <= 0) {
      toast({ title: "Validation Error", description: "Please enter a valid moisture percentage.", variant: "destructive" });
      return;
    }
    const sampleErr = validateSampleReadings();
    if (sampleErr) {
      toast({ title: "Sample readings required", description: sampleErr, variant: "destructive" });
      return;
    }

    const manualPriceValue = parseFloat(assessmentForm.manual_price);
    const calculatorPrice = assessmentForm.final_price || calculateSuggestedPrice();
    const suggestedPrice = (manualPriceValue && manualPriceValue > 0) ? manualPriceValue : calculatorPrice;

    setIsSubmitting(true);
    try {
      // Check for existing pending assessment to prevent duplicates
      const { data: existing } = await supabase
        .from('quality_assessments')
        .select('id')
        .eq('store_record_id', selectedRecord.id)
        .in('status', ['pending_admin_pricing', 'pending_quality_manager'])
        .maybeSingle();

      if (existing) {
        toast({ title: "Already Submitted", description: "This lot already has a pending admin pricing assessment.", variant: "destructive" });
        setIsSubmitting(false);
        return;
      }

      const assessmentData = {
        store_record_id: selectedRecord.id,
        batch_number: selectedRecord.batch_number || `BATCH-${Date.now()}`,
        assessed_by: employee?.name || employee?.email || 'Quality Controller',
        date_assessed: new Date().toISOString().split('T')[0],
        moisture: parseFloat(assessmentForm.moisture) || 0,
        group1_defects: parseFloat(assessmentForm.group1_defects) || 0,
        group2_defects: parseFloat(assessmentForm.group2_defects) || 0,
        below12: parseFloat(assessmentForm.below12) || 0,
        pods: parseFloat(assessmentForm.pods) || 0,
        husks: parseFloat(assessmentForm.husks) || 0,
        stones: parseFloat(assessmentForm.stones) || 0,
        fm: Number(assessmentForm.fm) || 0,
        outturn: Number(assessmentForm.outturn) || 0,
        suggested_price: suggestedPrice,
        final_price: 0,
        comments: assessmentForm.comments || null,
        status: isQualityHead ? 'approved' : 'pending_quality_manager',
        qm_original_price: suggestedPrice,
        reject_outturn_price: false,
        reject_final: false,
        physical_assessment_by: assessmentForm.physical_assessment_by?.trim() || null,
        form_number: assessmentForm.form_number?.trim() || null,
        analysis_file_id: assessmentForm.analysis_file_id || null,
        system_assessment_by: employee?.name || employee?.email || 'Quality Controller',
        sampling_order_id: linkedSamplingOrder?.id || null,
        sampling_order_number: linkedSamplingOrder?.order_number || null,
      } as any;

      // Use SECURITY DEFINER RPC to bypass RLS
      const { error: assessError } = await supabase
        .rpc('insert_quality_assessment', {
          assessment_data: assessmentData
        });

      if (assessError) throw assessError;

      const { error: updateError } = await supabase
        .from('coffee_records')
        .update({ status: isQualityHead ? 'inventory' : 'AWAITING_PRICING', updated_at: new Date().toISOString() })
        .eq('id', selectedRecord.id);

      if (updateError) throw updateError;

      toast({
        title: isQualityHead ? "Assessment Approved" : "Submitted to Quality Manager",
        description: isQualityHead
          ? "Quality assessment approved and released to Finance."
          : "Quality assessment saved and sent to the Quality Manager."
      });

      setSelectedRecord(null);
      setLinkedSamplingOrder(null);
      setEditingAssessmentId(null);
      setAssessmentForm({
        moisture: '', group1_defects: '', group2_defects: '', below12: '',
        pods: '', husks: '', stones: '', discretion: '', ref_price: '',
        fm: 0, actual_ott: 0, clean_d14: 0, outturn: 0, outturn_price: 0,
        final_price: 0, quality_note: '', reject_outturn_price: false,
        reject_final: false, manual_price: '', comments: '', use_manual_price: false,
        physical_assessment_by: '',
        form_number: '',
        analysis_file_id: ''
      });
      setActiveTab("pending");
      await refreshData();
    } catch (error) {
      console.error('Error submitting to admin:', error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : (error as { message?: string })?.message || "The assessment could not be saved. Your entries have been kept; please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitToFinance = async (assessmentId: string) => {
    if (readOnly) {
      toast({
        title: 'View-only mode',
        description: "You can't perform Quality tasks. You may view and approve only.",
        variant: 'destructive'
      });
      return;
    }
    try {
      await submitToFinance(assessmentId);
    } catch (error) {
      console.error('Error submitting to finance:', error);
    }
  };


  // GRN may only be printed once the Head of Quality has approved the assessment.
  // Rejected lots the Administrator bought at discretion count as approved.
  const isGrnPrintable = (assessment: any) =>
    !!assessment?.admin_discretion_buy ||
    (!assessment?.permanently_rejected &&
      !['pending_quality_manager', 'rejected', 'PERMANENTLY_REJECTED'].includes(
        String(assessment?.status || '')
      ));

  const handlePrintGRN = async (assessment: any) => {
    if (!isGrnPrintable(assessment)) {
      toast({
        title: 'Awaiting Quality Manager Approval',
        description: 'This GRN can only be printed after the Head of Quality approves the assessment.',
        variant: 'destructive',
      });
      return;
    }
    // First try to find in local storeRecords
    let storeRecord = storeRecords.find(record => record.id === assessment.store_record_id);
    
    // If not found locally (e.g., record status changed), fetch from database
    if (!storeRecord) {
      try {
        const { data, error } = await supabase
          .from('coffee_records')
          .select('*')
          .eq('id', assessment.store_record_id)
          .maybeSingle();
        
        if (error) {
          console.error('Error fetching coffee record:', error);
        }
        
        if (data) {
          storeRecord = {
            id: data.id,
            supplier_name: data.supplier_name,
            coffee_type: data.coffee_type,
            bags: data.bags,
            kilograms: data.kilograms,
            batch_number: data.batch_number,
            date: data.date,
            status: data.status,
            created_at: data.created_at,
            updated_at: data.updated_at
          };
        }
      } catch (err) {
        console.error('Failed to fetch coffee record:', err);
      }
    }
    
    if (storeRecord) {
      const qualityResult = `Moisture: ${assessment.moisture}%, Group 1 Defects: ${assessment.group1_defects}%, Group 2 Defects: ${assessment.group2_defects}%`;
      
      setGrnPrintModal({
        open: true,
        grnData: {
          grnNumber: `GRN-${assessment.batch_number}`,
          supplierName: storeRecord.supplier_name || 'Unknown Supplier',
          supplierId: (storeRecord as any).supplier_id || undefined,
          coffeeType: storeRecord.coffee_type || 'Unknown Coffee Type', 
          qualityAssessment: qualityResult,
          numberOfBags: storeRecord.bags || 0,
          totalKgs: storeRecord.kilograms || 0,
          unitPrice: assessment.final_price || assessment.suggested_price || 0,
          assessedBy: assessment.assessed_by || 'Quality Controller',
          physicalAssessmentBy: (assessment as any).physical_assessment_by || undefined,
          inputBy: (storeRecord as any).created_by || undefined,
          deliveryDate: (storeRecord as any).date || (storeRecord as any).created_at || undefined,
          assessmentDate: assessment.date_assessed || (assessment as any).created_at || undefined,
          createdAt: assessment.date_assessed || new Date().toISOString(),
          moisture: assessment.moisture,
          group1_defects: assessment.group1_defects,
          group2_defects: assessment.group2_defects,
          below12: assessment.below12,
          pods: assessment.pods,
          husks: assessment.husks,
          stones: assessment.stones,
          printedBy: employee?.name || employee?.email || 'Unknown'
        }
      });
    } else {
      toast({
        title: "Error",
        description: "Could not find store record for this assessment",
        variant: "destructive"
      });
    }
  };

  const formatCurrency = (amount: number) => {
    return `UGX ${amount.toLocaleString()}`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" />Pending</Badge>;
      case 'assessed':
        return <Badge variant="default"><CheckCircle2 className="h-3 w-3 mr-1" />Assessed</Badge>;
      case 'submitted_to_finance':
        return <Badge variant="outline"><Send className="h-3 w-3 mr-1" />Sent to Finance</Badge>;
      case 'paid':
        return <Badge variant="default" className="bg-green-600"><CheckCircle2 className="h-3 w-3 mr-1" />Paid</Badge>;
      case 'in_drying':
        return <Badge variant="outline" className="border-orange-500 text-orange-600"><Droplets className="h-3 w-3 mr-1" />In Drying</Badge>;
      case 'rejected':
        return <Badge variant="destructive"><XCircle className="h-3 w-3 mr-1" />Rejected</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <Layout title="Quality Control" subtitle="Loading quality control data...">
        <div className="flex items-center justify-center h-96">
          <div className="flex flex-col items-center space-y-4">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <p className="text-gray-600">Loading quality control data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Quality Control" subtitle="Error loading data">
        <div className="space-y-6">
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              {error}
            </AlertDescription>
          </Alert>
          <div className="flex gap-4">
            <Button onClick={handleRefresh} variant="outline" disabled={isRefreshing}>
              {isRefreshing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              {isRefreshing ? 'Refreshing...' : 'Retry'}
            </Button>
          </div>
        </div>
      </Layout>
    );
  }

  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <Layout 
      title="Quality Control" 
      subtitle={`Coffee quality assessment and management - ${currentDate}`}
    >
      <div className="space-y-6">
        {readOnly && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              View-only mode: you can review and approve, but cannot perform Quality tasks.
            </AlertDescription>
          </Alert>
        )}
        <TodayPricesPrintCard />
        {/* Current Prices Display */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Current Market Prices
              <Button 
                variant="outline" 
                size="sm" 
                onClick={refreshPrices}
                className="ml-auto"
              >
                <RefreshCw className="h-4 w-4 mr-1" />
                Refresh Prices
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handleRefresh}
                disabled={isRefreshing}
              >
                {isRefreshing ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1" />
                )}
                {isRefreshing ? 'Refreshing...' : 'Refresh Data'}
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center p-3 bg-green-50 rounded-lg">
                <p className="text-sm text-gray-600">Drugar Local</p>
                <p className="text-lg font-bold text-green-600">UGX {prices.drugarLocal.toLocaleString()}/kg</p>
              </div>
              <div className="text-center p-3 bg-blue-50 rounded-lg">
                <p className="text-sm text-gray-600">Wugar Local</p>
                <p className="text-lg font-bold text-blue-600">UGX {prices.wugarLocal.toLocaleString()}/kg</p>
              </div>
              <div className="text-center p-3 bg-purple-50 rounded-lg">
                <p className="text-sm text-gray-600">Robusta FAQ</p>
                <p className="text-lg font-bold text-purple-600">UGX {prices.robustaFaqLocal.toLocaleString()}/kg</p>
              </div>
              <div className="text-center p-3 bg-amber-50 rounded-lg">
                <p className="text-sm text-gray-600">Exchange Rate</p>
                <p className="text-lg font-bold text-amber-600">UGX {prices.exchangeRate.toLocaleString()}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          {activeTab !== "overview" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveTab("overview")}
              className="gap-1"
            >
              ← Back to Overview
            </Button>
          )}

          <TabsContent value="overview">
            <Button variant="outline" className="mb-4 gap-2" onClick={() => setActiveTab('analysis-postings')}>
              <FileText className="h-4 w-4" />Quality Analysis Postings
              {(postingCounts.data?.total ?? 0) > 0 && <Badge variant="secondary">{postingCounts.data?.total}</Badge>}
              {(postingCounts.data?.pending ?? 0) > 0 && <Badge variant="destructive">{postingCounts.data?.pending} awaiting review</Badge>}
            </Button>
            <QualityOverviewTab
              onNavigate={setActiveTab}
              tabIds={{
                assessments: "pending",
                approvals: "approvals",
                reevaluation: "reevaluation",
                files: "analysis-files",
                analysisForm: "analysis-form",
                warehouse: "warehouse",
                dispatch: "dispatch",
                checklist: "checklist",
                analytics: "analytics",
                performance: "performance",
                history: "assessments",
                modifications: "modifications",
                priceCalculator: "calculator",
                quickAnalyses: "quick-analyses",
                training: "training",
                recommendations: "recommendations",
                defects: "defects",
                reports: "reports",
                adminPricing: "admin-pricing",
                discretion: "discretion",
                samplingOrders: "sampling-orders",
              }}
            />
          </TabsContent>

          <TabsContent value="analysis-postings"><QualityAnalysisPostings /></TabsContent>

          <TabsContent value="pending">
            <Card>
              <CardHeader>
                <CardTitle>Pending Quality Assessments</CardTitle>
                <CardDescription>Coffee deliveries awaiting quality assessment</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-4">
                  <Input
                    placeholder="Search by supplier name, batch number, or weight (kgs)..."
                    value={pendingSearch}
                    onChange={(e) => setPendingSearch(e.target.value)}
                    className="max-w-md"
                  />
                </div>
                <OverdueAssessmentsBar lots={pendingRecords as any} overdueOnly={overdueOnly} onToggle={setOverdueOnly} />
                {pendingRecords.length === 0 ? (
                  <div className="text-center py-12">
                    <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">All Assessments Complete</h3>
                    <p className="text-gray-500">No pending coffee deliveries require assessment</p>
                  </div>
                ) : filteredPendingRecords.length === 0 ? (
                  <div className="text-center py-12">
                    <AlertTriangle className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-semibold mb-2">No results found</h3>
                    <p className="text-muted-foreground">No pending assessments match your search criteria</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch Number</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Coffee Type</TableHead>
                        <TableHead>Weight (kg)</TableHead>
                        <TableHead>Bags</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPendingRecords.map((record) => (
                        <TableRow 
                          key={record.id}
                          id={`row-${record.id}`}
                          className={cn(
                            isOverdue(record as any) && "bg-destructive/5",
                            isHighlighted(record.id, record.batch_number) && "ring-2 ring-primary ring-offset-2 bg-primary/10 animate-pulse-highlight"
                          )}
                        >
                          <TableCell className="font-medium">{record.batch_number}</TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="font-medium">{record.supplier_name}</div>
                              {(record as any).supplier_code && (
                                <div className="text-xs text-muted-foreground">{(record as any).supplier_code}</div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{record.coffee_type}</Badge>
                          </TableCell>
                        <TableCell>{record.kilograms?.toLocaleString()}</TableCell>
                        <TableCell>{record.bags}</TableCell>
                          <TableCell>{record.date}</TableCell>
                          <TableCell>{isOverdue(record as any) ? <Badge variant="destructive">{daysPending(record as any)} days overdue</Badge> : getStatusBadge(record.status)}</TableCell>
                          <TableCell>
                            <Button 
                              size="sm" 
                              onClick={() => handleStartAssessment(record)}
                              className="mr-2"
                              disabled={readOnly}
                            >
                              <Eye className="h-4 w-4 mr-1" />
                              Assess
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="modifications">
            <Card>
              <CardHeader>
                <CardTitle>Modification Requests</CardTitle>
                <CardDescription>Rejected payments sent to quality for modification</CardDescription>
              </CardHeader>
              <CardContent>
                {pendingModificationRequests.length === 0 ? (
                  <div className="text-center py-12">
                    <Edit className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">No Modification Requests</h3>
                    <p className="text-gray-500">No rejected payments require quality modification</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch Number</TableHead>
                        <TableHead>Payment ID</TableHead>
                        <TableHead>Requested By</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Comments</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingModificationRequests.map((request) => (
                        <TableRow key={request.id}>
                          <TableCell className="font-medium">{request.batchNumber || 'N/A'}</TableCell>
                          <TableCell>{request.originalPaymentId}</TableCell>
                          <TableCell>{request.requestedBy}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{request.reason.replace('_', ' ')}</Badge>
                          </TableCell>
                          <TableCell>{request.comments || 'N/A'}</TableCell>
                          <TableCell>{new Date(request.createdAt).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Button 
                              size="sm" 
                              onClick={() => handleStartModification(request)}
                              disabled={readOnly}
                            >
                              <Edit className="h-4 w-4 mr-1" />
                              Modify
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="assessments">
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Quality Assessments</CardTitle>
                      <CardDescription>Completed and submitted quality assessments</CardDescription>
                    </div>
                    <div className="flex gap-2 items-center">
                      <Select value={selectedDate} onValueChange={setSelectedDate}>
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Select date" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="today">Today</SelectItem>
                          <SelectItem value="custom">Custom Date</SelectItem>
                          <SelectItem value="all">All Dates</SelectItem>
                        </SelectContent>
                      </Select>
                      {selectedDate === 'custom' && (
                        <input
                          type="date"
                          value={customDate}
                          onChange={(e) => setCustomDate(e.target.value)}
                          className="px-3 py-2 border rounded-md"
                        />
                      )}
                      <Badge variant="outline" className="ml-2">
                        {filteredAssessments.length} assessment{filteredAssessments.length !== 1 ? 's' : ''}
                      </Badge>
                      {canPrintGRN && selectedForBulkPrint.length > 0 && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            const grnDataList: GRNData[] = [];
                            for (const id of selectedForBulkPrint) {
                              const assessment = filteredAssessments.find((a: any) => a.id === id);
                              if (!assessment) continue;
                              let storeRecord = storeRecords.find(record => record.id === assessment.store_record_id);
                              if (!storeRecord) {
                                const { data } = await supabase.from('coffee_records').select('*').eq('id', assessment.store_record_id).maybeSingle();
                                if (data) storeRecord = { id: data.id, supplier_name: data.supplier_name, coffee_type: data.coffee_type, bags: data.bags, kilograms: data.kilograms, batch_number: data.batch_number, date: data.date, status: data.status, created_at: data.created_at, updated_at: data.updated_at };
                              }
                              if (storeRecord) {
                                grnDataList.push({
                                  grnNumber: `GRN-${assessment.batch_number}`,
                                  batchNumber: assessment.batch_number,
                                  inventoryBatchId: assessment.batch_number,
                                  supplierName: storeRecord.supplier_name || 'Unknown',
                                  supplierId: (storeRecord as any).supplier_id || undefined,
                                  coffeeType: storeRecord.coffee_type || 'Unknown',
                                  numberOfBags: storeRecord.bags || 0,
                                  totalKgs: storeRecord.kilograms || 0,
                                  unitPrice: assessment.final_price || assessment.suggested_price || 0,
                                  assessedBy: assessment.assessed_by || 'Quality Controller',
                                  physicalAssessmentBy: (assessment as any).physical_assessment_by || undefined,
                                  inputBy: (storeRecord as any).created_by || undefined,
                                  discretionBy: (assessment as any).admin_discretion_by || undefined,
                                  isDiscretionBuy: (assessment as any).admin_discretion_buy || undefined,
                                  createdAt: assessment.date_assessed || new Date().toISOString(),
                                  moisture: assessment.moisture,
                                  group1_defects: assessment.group1_defects,
                                  group2_defects: assessment.group2_defects,
                                  below12: assessment.below12,
                                  pods: assessment.pods,
                                  husks: assessment.husks,
                                  stones: assessment.stones,
                                  printedBy: employee?.name || employee?.email || 'Unknown',
                                });
                              }
                            }
                            if (grnDataList.length > 0) {
                              await openBulkGRNPrintWindow(grnDataList);
                              // Mark all as printed in quality_assessments and coffee_records
                              for (const id of selectedForBulkPrint) {
                                const assessment = filteredAssessments.find((a: any) => a.id === id);
                                if (!assessment) continue;
                                await supabase.from('quality_assessments').update({
                                  grn_printed: true,
                                  grn_printed_by: employee?.name || employee?.email || 'Unknown',
                                  grn_printed_at: new Date().toISOString()
                                }).eq('id', assessment.id);
                                if (assessment.store_record_id) {
                                  await (supabase.from('coffee_records') as any).update({
                                    grn_printed_at: new Date().toISOString(),
                                    grn_printed_by: employee?.email || 'unknown',
                                  }).eq('id', assessment.store_record_id);
                                }
                              }
                              refreshData();
                              toast({ title: "Bulk GRN Printed", description: `${grnDataList.length} GRN documents printed and marked.` });
                            }
                            setSelectedForBulkPrint([]);
                          }}
                        >
                          <Printer className="h-4 w-4 mr-1" />
                          Bulk Print GRN ({selectedForBulkPrint.length})
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by batch number, supplier, or status..."
                      value={assessmentSearch}
                      onChange={(e) => setAssessmentSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredAssessments.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      {selectedDate === 'today' ? 'No Assessments Today' : 'No Assessments Found'}
                    </h3>
                    <p className="text-gray-500">
                      {selectedDate === 'today' 
                        ? 'No quality assessments completed today. Try selecting "All Dates" to view past assessments.'
                        : 'No quality assessments found for the selected date.'
                      }
                    </p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            checked={
                              filteredAssessments.filter((a: any) => isGrnPrintable(a) && !a.grn_printed).length > 0 &&
                              selectedForBulkPrint.length === filteredAssessments.filter((a: any) => isGrnPrintable(a) && !a.grn_printed).length
                            }
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedForBulkPrint(
                                  filteredAssessments.filter((a: any) => isGrnPrintable(a) && !a.grn_printed).map((a: any) => a.id)
                                );
                              } else {
                                setSelectedForBulkPrint([]);
                              }
                            }}
                          />
                        </TableHead>
                        <TableHead>Batch Number</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Moisture %</TableHead>
                        <TableHead>Defects</TableHead>
                        <TableHead>Final Price</TableHead>
                        <TableHead>Date Assessed</TableHead>
                        <TableHead>Assessed By</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>GRN</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssessments.map((assessment) => (
                        <TableRow 
                          key={assessment.id}
                          id={`row-${assessment.id}`}
                          className={cn(
                            isHighlighted(assessment.id, assessment.batch_number) && "ring-2 ring-primary ring-offset-2 bg-primary/10 animate-pulse-highlight"
                          )}
                        >
                          <TableCell>
                             <Checkbox
                               disabled={!isGrnPrintable(assessment) || (!!(assessment as any).grn_printed && !isAdmin())}
                              checked={selectedForBulkPrint.includes(assessment.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedForBulkPrint(prev => [...prev, assessment.id]);
                                } else {
                                  setSelectedForBulkPrint(prev => prev.filter(id => id !== assessment.id));
                                }
                              }}
                            />
                          </TableCell>
                          <TableCell className="font-medium"><div className="flex flex-col gap-1 items-start">{assessment.batch_number}<SystemAnalysisFormButton assessment={assessment} recordId={assessment.store_record_id} /></div></TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <div className="font-medium">{assessment.supplier_name || 'Unknown'}</div>
                              {(assessment as any).supplier_code && (
                                <div className="text-xs text-muted-foreground">{(assessment as any).supplier_code}</div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Droplets className="h-4 w-4 text-blue-500" />
                              {assessment.moisture}%
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">
                              <div>G1: {assessment.group1_defects}%</div>
                              <div>G2: {assessment.group2_defects}%</div>
                            </div>
                          </TableCell>
                          <TableCell className="font-bold text-green-600">
                            UGX {(assessment.final_price || assessment.suggested_price)?.toLocaleString()}
                          </TableCell>
                          <TableCell>{assessment.date_assessed}</TableCell>
                          <TableCell>
                            <div className="text-xs">
                              {(assessment as any).physical_assessment_by && (
                                <div><span className="text-muted-foreground">Physical:</span> {(assessment as any).physical_assessment_by}</div>
                              )}
                              <div>
                                <span className="text-muted-foreground">System:</span>{' '}
                                {(assessment as any).system_assessment_by || assessment.assessed_by || '—'}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>{getStatusBadge(assessment.status)}</TableCell>
                          <TableCell>
                            {(assessment as any).grn_printed ? (
                              <div className="space-y-0.5">
                                <Badge variant="secondary" className="text-xs gap-1">
                                  <CheckCircle className="h-3 w-3 text-green-500" />
                                  Printed
                                </Badge>
                                <p className="text-[10px] text-muted-foreground">{(assessment as any).grn_printed_by}</p>
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-xs">Not Printed</Badge>
                            )}
                          </TableCell>
                           <TableCell>
                             <div className="flex gap-2">
                               {isAdmin() && (
                                 <Button 
                                   size="sm" 
                                   variant="outline"
                                   onClick={() => { setChainAssessment(assessment); setChainOpen(true); }}
                                 >
                                   <Eye className="h-4 w-4 mr-1" />
                                   View
                                 </Button>
                               )}
                              <Button 
                                size="sm" 
                                variant="outline"
                                onClick={() => handleEditAssessment(assessment)}
                                disabled={readOnly}
                              >
                                <Edit className="h-4 w-4 mr-1" />
                                Edit
                              </Button>
                              {!canPrintGRN || !isGrnPrintable(assessment) ? (
                                !canPrintGRN ? null : (
                                  <Badge variant="outline" className="text-xs self-center">
                                    Awaiting QM approval
                                  </Badge>
                                )
                              ) : !(assessment as any).grn_printed ? (
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={() => handlePrintGRN(assessment)}
                                >
                                  <Printer className="h-4 w-4 mr-1" />
                                  Print GRN
                                </Button>
                              ) : isAdmin() ? (
                                <Button 
                                  size="sm" 
                                  variant="ghost"
                                  onClick={() => handlePrintGRN(assessment)}
                                >
                                  <Printer className="h-4 w-4 mr-1" />
                                  Reprint
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
            <AssessmentChainDialog
              assessment={chainAssessment}
              open={chainOpen}
              onOpenChange={setChainOpen}
            />
          </TabsContent>

          <TabsContent value="calculator">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-5 w-5" />
                  Quick Price Calculator
                </CardTitle>
                <CardDescription>
                  Use this calculator to quickly estimate coffee prices using current reference prices from Data Analyst
                </CardDescription>
              </CardHeader>
              <CardContent>
                <QualityPriceCalculator />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="quick-analyses">
            <QuickAnalysesList />
          </TabsContent>

          <TabsContent value="sampling-orders">
            <SamplingOrdersTab />
          </TabsContent>

          <TabsContent value="analysis-files">
            <QualityAnalysisFilesTab />
          </TabsContent>

          <TabsContent value="analysis-form">
            <QualityAnalysisFormDownload />
          </TabsContent>

          <TabsContent value="reevaluation"><ReEvaluationTab /></TabsContent>
          <TabsContent value="calibration"><CalibrationTab /></TabsContent>
          <TabsContent value="defects"><DefectLibraryTab /></TabsContent>
          {isQualityHead && <TabsContent value="analytics"><SupplierAnalyticsTab /></TabsContent>}
          <TabsContent value="warehouse"><WarehouseMonitoringTab /></TabsContent>
          <TabsContent value="dispatch"><DispatchMonitoringTab /></TabsContent>
          {isQualityHead && <TabsContent value="recommendations"><RecommendationsTab /></TabsContent>}
          <TabsContent value="training"><TrainingTab /></TabsContent>
          <TabsContent value="checklist"><DailyChecklistTab /></TabsContent>
          {isQualityHead && <TabsContent value="performance"><PerformanceTab /></TabsContent>}

          {canAccessAdminPriceCalculator && (
            <TabsContent value="admin-pricing">
              <AdminQualityPricingReview />
            </TabsContent>
          )}

          <TabsContent value="price-calculator">
            {!selectedRecord && (
              <Card>
                <CardHeader>
                  <CardTitle>No delivery selected</CardTitle>
                  <CardDescription>
                    Pick a pending delivery to price it, or use the standalone Quick Price Calculator.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2">
                  <Button variant="outline" onClick={() => setActiveTab("pending")}>Go to pending assessments</Button>
                  <Button onClick={() => setActiveTab("calculator")}>
                    <Calculator className="h-4 w-4 mr-2" /> Quick Price Calculator
                  </Button>
                </CardContent>
              </Card>
            )}
            {selectedRecord && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    {editingAssessmentId ? 'Edit' : 'Price'} Assessment - {selectedRecord.batch_number}
                  </CardTitle>
                  <CardDescription>
                    Supplier: {selectedRecord.supplier_name}{(selectedRecord as any).supplier_code ? ` (${(selectedRecord as any).supplier_code})` : ''} | Coffee Type: {selectedRecord.coffee_type} | Weight: {selectedRecord.kilograms} kg
                    {editingAssessmentId && (
                      <Badge variant="outline" className="ml-2">Editing Existing Assessment</Badge>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Assessor identification — required before saving */}
                  <div className="border-2 border-primary/40 rounded-lg p-4 bg-primary/5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="physical_assessment_by" className="text-base font-semibold">
                          Physical Assessment By <span className="text-destructive">*</span>
                        </Label>
                        <div className="mt-2">
                          <EmployeeCombobox
                            id="physical_assessment_by"
                            value={assessmentForm.physical_assessment_by}
                            onChange={(name) => setAssessmentForm({...assessmentForm, physical_assessment_by: name})}
                            disabled={readOnly}
                            placeholder="Select employee who did physical assessment..."
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="form_number" className="text-base font-semibold">
                          Physical Form Number <span className="text-destructive">*</span>
                        </Label>
                        <div className="mt-2">
                          <Input
                            id="form_number"
                            value={assessmentForm.form_number}
                            onChange={(e) => setAssessmentForm({ ...assessmentForm, form_number: e.target.value })}
                            disabled={readOnly}
                            placeholder="GAC QA 0001"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Number printed on the physical quality analysis form
                        </p>
                      </div>
                    </div>
                    <div className="mt-4">
                      <SamplingOrderMatch
                        supplierName={(selectedRecord as any)?.supplier_name || ''}
                        value={linkedSamplingOrder?.id || ''}
                        onChange={(o) => {
                          setLinkedSamplingOrder(o);
                          if (o) {
                            setAssessmentForm((prev: any) => ({
                              ...prev,
                              physical_assessment_by: prev.physical_assessment_by || o.sampled_by || '',
                              comments: prev.comments || `Priced from sampling order ${o.order_number} (${o.sample_type}) sampled by ${o.sampled_by}.`,
                            }));
                          }
                        }}
                        disabled={readOnly}
                      />
                    </div>
                    <div className="mt-4">
                      <Label className="text-base font-semibold">Stamped Analysis Form</Label>
                      <p className="text-xs text-muted-foreground mb-2">
                        Attach the signed &amp; stamped analysis already uploaded in Analysis Files.
                      </p>
                      <SavedAnalysisPicker
                        value={assessmentForm.analysis_file_id}
                        formNumber={assessmentForm.form_number}
                        supplierHint={(selectedRecord as any)?.supplier_name || ''}
                        disabled={readOnly}
                        onChange={(f) =>
                          setAssessmentForm((prev: any) => ({
                            ...prev,
                            analysis_file_id: f?.id || '',
                            form_number: f?.form_number || prev.form_number,
                          }))
                        }
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      System assessment by: <span className="font-medium text-foreground">{employee?.name || employee?.email || 'Quality Controller'}</span>
                    </p>
                  </div>
                  {isRobustaCoffee(selectedRecord.coffee_type) ? (
                    <RobustaPriceCalculator
                      key={selectedRecord.id}
                      embedded
                      initialValues={{
                        refPrice: assessmentForm.ref_price,
                        moisture: assessmentForm.moisture,
                        g1Defects: assessmentForm.group1_defects,
                        g2Defects: assessmentForm.group2_defects,
                        less12: assessmentForm.below12,
                        pods: assessmentForm.pods,
                        husks: assessmentForm.husks,
                        stones: assessmentForm.stones,
                        discretion: assessmentForm.discretion || '0',
                      }}
                      onCalculationChange={(results, state) => setAssessmentForm(prev => ({
                        ...prev,
                        ref_price: state.refPrice,
                        moisture: state.moisture,
                        group1_defects: state.g1Defects,
                        group2_defects: state.g2Defects,
                        below12: state.less12,
                        pods: state.pods,
                        husks: state.husks,
                        stones: state.stones,
                        discretion: state.discretion,
                        fm: results.totalFM,
                        actual_ott: results.outturn,
                        clean_d14: 0,
                        outturn: results.outturn,
                        outturn_price: 0,
                        final_price: results.isRejected ? 0 : results.actualPricePerKg,
                        quality_note: results.isRejected ? 'Rejected by Robusta quality limits' : `Deduction/kg: UGX ${results.deductionPerKg}`,
                        reject_outturn_price: results.isRejected,
                        reject_final: results.isRejected,
                        manual_price: prev.use_manual_price ? prev.manual_price : '',
                      }))}
                    />
                  ) : <ArabicaPriceCalculator
                    key={selectedRecord.id}
                    initialValues={{
                      refPrice: assessmentForm.ref_price,
                      moisture: assessmentForm.moisture,
                      gp1: assessmentForm.group1_defects,
                      gp2: assessmentForm.group2_defects,
                      less12: assessmentForm.below12,
                      pods: assessmentForm.pods,
                      husks: assessmentForm.husks,
                      stones: assessmentForm.stones,
                      discretion: assessmentForm.discretion
                    }}
                    onPriceChange={(price) => {
                      setAssessmentForm(prev => ({
                        ...prev,
                        manual_price: price ? price.toString() : ''
                      }));
                    }}
                    onCalculationChange={(results, calculatorState) => {
                      setAssessmentForm(prev => ({
                        ...prev,
                        // Quality parameters from calculator state
                        moisture: calculatorState.moisture,
                        group1_defects: calculatorState.gp1,
                        group2_defects: calculatorState.gp2,
                        below12: calculatorState.less12,
                        pods: calculatorState.pods,
                        husks: calculatorState.husks,
                        stones: calculatorState.stones,
                        discretion: calculatorState.discretion,
                        ref_price: calculatorState.refPrice,
                        // Calculation results
                        fm: results.fm,
                        actual_ott: results.actualOtt,
                        clean_d14: results.cleanD14,
                        outturn: typeof results.outturn === 'number' ? results.outturn : 0,
                        outturn_price: typeof results.outturnPrice === 'number' ? results.outturnPrice : 0,
                        final_price: typeof results.finalPrice === 'number' ? results.finalPrice : 0,
                        quality_note: results.qualityNote,
                        reject_outturn_price: results.rejectOutturnPrice,
                        reject_final: results.rejectFinal
                      }));
                    }}
                  />}
                  
                  {/* Price Selection Toggle */}
                  <div className="border rounded-lg p-4 bg-muted/50 space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-base font-semibold">Price Selection Method</Label>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={!assessmentForm.use_manual_price ? "default" : "outline"}
                          onClick={() => setAssessmentForm({...assessmentForm, use_manual_price: false})}
                          disabled={readOnly}
                        >
                          <Calculator className="h-4 w-4 mr-2" />
                          Use Calculator Price
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={assessmentForm.use_manual_price ? "default" : "outline"}
                          onClick={() => setAssessmentForm({...assessmentForm, use_manual_price: true})}
                          disabled={readOnly}
                        >
                          <Edit3 className="h-4 w-4 mr-2" />
                          Enter Manual Price
                        </Button>
                      </div>
                    </div>

                    {/* Show calculated price or manual input based on toggle */}
                    {!assessmentForm.use_manual_price ? (
                      <div className="bg-background rounded-md p-4 border-2 border-primary/20">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-muted-foreground">Calculator Final Price (per kg):</span>
                          <span className="text-2xl font-bold text-primary">
                            UGX {assessmentForm.final_price ? assessmentForm.final_price.toLocaleString() : '0'}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          This unit price is automatically calculated based on quality parameters above
                        </p>
                        {selectedRecord && (
                          <div className="mt-3 pt-3 border-t">
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">Total Amount:</span>
                              <span className="font-semibold">
                                UGX {((assessmentForm.final_price || 0) * (selectedRecord.kilograms || 0)).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {assessmentForm.final_price?.toLocaleString()} × {selectedRecord.kilograms} kg
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <Label htmlFor="manual_price">Enter Manual Price (UGX per kg)</Label>
                        <Input
                          id="manual_price"
                          type="number"
                          step="1"
                          value={assessmentForm.manual_price}
                          onChange={(e) => setAssessmentForm({...assessmentForm, manual_price: e.target.value})}
                          placeholder="Enter unit price per kilogram"
                          disabled={readOnly}
                          className="text-lg font-semibold"
                        />
                        {selectedRecord && assessmentForm.manual_price && (
                          <div className="mt-2 p-2 bg-muted rounded text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Total Amount:</span>
                              <span className="font-semibold">
                                UGX {(parseFloat(assessmentForm.manual_price) * (selectedRecord.kilograms || 0)).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                              {parseFloat(assessmentForm.manual_price).toLocaleString()} × {selectedRecord.kilograms} kg
                            </p>
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground mt-1">
                          Enter unit price per kg (not total amount)
                        </p>
                      </div>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-1 gap-6 mt-6">
                    <div>
                      <Label htmlFor="assessment_comments">Assessment Comments</Label>
                      <Textarea
                        id="assessment_comments"
                        value={assessmentForm.comments}
                        onChange={(e) => setAssessmentForm({...assessmentForm, comments: e.target.value})}
                        placeholder="Quality assessment notes..."
                        rows={3}
                        disabled={readOnly}
                      />
                    </div>
                  </div>
                  
                  <div className="flex gap-3 flex-wrap">
                    <Button 
                      onClick={handleSubmitAssessment} 
                      className="flex-1"
                      disabled={
                        readOnly || 
                        isSubmitting ||
                        (
                          !(parseFloat(assessmentForm.manual_price) > 0) && 
                          !assessmentForm.final_price && 
                          !calculateSuggestedPrice()
                        )
                      }
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          {editingAssessmentId ? 'Update Assessment' : 'Save & Send to Finance'}
                        </>
                      )}
                    </Button>
                    <Button 
                      variant="secondary"
                      onClick={handleSubmitToAdmin} 
                      className="flex-1"
                      disabled={
                        readOnly || 
                        isSubmitting ||
                        !assessmentForm.moisture
                      }
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4 mr-2" />
                          Submit to Admin for Pricing
                        </>
                      )}
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        setSelectedRecord(null);
                        setLinkedSamplingOrder(null);
                        setEditingAssessmentId(null);
                        setActiveTab("pending");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {isQualityHead && (
            <TabsContent value="approvals">
              <QualityApprovalsTab />
            </TabsContent>
          )}

          {isQualityHead && (
            <TabsContent value="discretion">
              <AdminRejectedLotsReview />
            </TabsContent>
          )}

          {isQualityHead && (
            <TabsContent value="reports">
              <QualityAssessmentReports assessments={qualityAssessments} />
            </TabsContent>
          )}

          {isQualityHead && (
            <TabsContent value="history">
              <AssessmentHistoryTab />
            </TabsContent>
          )}

        </Tabs>
        
        {/* GRN Print Modal */}
        <GRNPrintModal 
          open={grnPrintModal.open}
          onClose={() => setGrnPrintModal({open: false, grnData: null})}
          grnData={grnPrintModal.grnData}
          onPrinted={async () => {
            // Find the assessment that matches this GRN
            const batchNum = grnPrintModal.grnData?.grnNumber?.replace('GRN-', '');
            const assessment = qualityAssessments.find((a: any) => a.batch_number === batchNum);
            if (assessment) {
              await supabase.from('quality_assessments').update({
                grn_printed: true,
                grn_printed_by: employee?.name || 'Unknown',
                grn_printed_at: new Date().toISOString()
              }).eq('id', assessment.id);
              refreshData();
            }
          }}
        />
      </div>
    </Layout>
  );
};

export default QualityControl;
