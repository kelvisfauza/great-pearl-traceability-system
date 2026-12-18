import { useState } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "@/lib/router-compat";
import { Loader2, CheckCircle, XCircle, Copy } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useActivityTracker } from "@/hooks/useActivityTracker";
import { executeOrQueue } from "@/lib/offline/queue";
import { notifyTeams } from "@/lib/teamsNotify";
import EmployeeCombobox from "@/components/quality/EmployeeCombobox";
import { useQualityRole } from "@/hooks/useQualityRole";
import { snapshotFromReadings } from "@/lib/qualityPriceCalculator";
import { coffeeRejectionReason } from '@/lib/coffeeRejectionRules';
import { assessmentInsertPayload } from '@/lib/assessmentPayload';

interface QualityAssessmentFormProps {
  lot: any;
}

interface AssessmentForm {
  moisture_content: number;
  robusta_in_arabica_percentage: number;
  group1_percentage: number;
  group2_percentage: number;
  pods_percentage: number;
  husks_percentage: number;
  fm_percentage: number;
  outturn_percentage: number;
  unit_price_ugx: number;
  quantity_kg: number;
  comments: string;
  physical_assessment_by: string;
  form_number: string;
}

const QualityAssessmentForm = ({ lot }: QualityAssessmentFormProps) => {
  const { employee } = useAuth();
  const { isQualityHead } = useQualityRole();
  const submitStatus = isQualityHead ? 'approved' : 'pending_quality_manager';
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { trackFormSubmission, trackTaskCompletion } = useActivityTracker();
  const [isRejecting, setIsRejecting] = useState(false);
  const [generatedRef, setGeneratedRef] = useState<string | null>(null);
  
  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<AssessmentForm>({
    defaultValues: {
      quantity_kg: lot.kilograms,
      moisture_content: 12,
      robusta_in_arabica_percentage: 0,
      group1_percentage: 0,
      group2_percentage: 0,
      pods_percentage: 0,
      husks_percentage: 0,
      fm_percentage: 0,
      outturn_percentage: 62,
      physical_assessment_by: '',
      form_number: ''
    }
  });

  // Watch values for auto-rejection logic
  const robustaPercentage = watch('robusta_in_arabica_percentage');
  const g1Percentage = watch('group1_percentage');
  
  const isArabica = lot.coffee_type?.toLowerCase().includes('arabica');
  const rejectionReason = coffeeRejectionReason({
    moisture: Number(watch('moisture_content')) || 0,
    gp1: Number(g1Percentage) || 0,
    gp2: Number(watch('group2_percentage')) || 0,
    less12: 0,
    pods: Number(watch('pods_percentage')) || 0,
    husks: Number(watch('husks_percentage')) || 0,
    stones: Math.max(0, (Number(watch('fm_percentage')) || 0) - (Number(watch('pods_percentage')) || 0) - (Number(watch('husks_percentage')) || 0)),
    robustaInArabica: Number(robustaPercentage) || 0,
  }, isArabica);
  const shouldAutoReject = rejectionReason !== null;

  const submitForPricing = useMutation({
    mutationFn: async (data: AssessmentForm) => {
      const calcSnapshot = await snapshotFromReadings({
        moisture: data.moisture_content,
        group1_defects: data.group1_percentage,
        group2_defects: data.group2_percentage,
        pods: data.pods_percentage,
        husks: data.husks_percentage,
        fm: data.fm_percentage,
        robusta_in_arabica: data.robusta_in_arabica_percentage,
      }, lot.coffee_type);
      const payload = {
        ...(calcSnapshot || {}),
        store_record_id: lot.id,
        batch_number: lot.batch_number,
        assessed_by: employee?.email || '',
        physical_assessment_by: data.physical_assessment_by,
        form_number: data.form_number?.trim() || null,
        system_assessment_by: (employee as any)?.name || employee?.email || '',
        date_assessed: new Date().toISOString().split('T')[0],
        moisture: data.moisture_content,
        group1_defects: data.group1_percentage,
        group2_defects: data.group2_percentage,
        pods: data.pods_percentage,
        husks: data.husks_percentage,
        fm: data.fm_percentage,
        outturn: data.outturn_percentage,
        suggested_price: data.unit_price_ugx,
        final_price: null,
        comments: data.comments,
        status: submitStatus,
        qm_original_price: data.unit_price_ugx,
        _coffee_record_status_update: 'AWAITING_PRICING',
      };

      return await executeOrQueue({
        kind: 'quality_assessment',
        payload,
        user_label: `Batch ${lot.batch_number} • ${lot.supplier_name || ''}`,
        perform: async (client_op_id) => {
          const { data: assessment, error: assessError } = await supabase
            .from('quality_assessments')
            .insert(assessmentInsertPayload({ ...payload, client_op_id }) as any)
            .select()
            .single();
          if (assessError) throw assessError;
          const { error: updateError } = await supabase
            .from('coffee_records')
            .update({ status: 'AWAITING_PRICING' })
            .eq('id', lot.id);
          if (updateError) throw updateError;
          return assessment;
        }
      });
    },
    onSuccess: (result: any) => {
      trackFormSubmission('quality_assessment');
      trackTaskCompletion('quality assessment');
      const queued = result?.queued;
      const assessment = result?.data;
      const ref = assessment?.assessment_ref;
      if (ref) setGeneratedRef(ref);
      toast({
        title: queued ? "Saved offline" : "Assessment Submitted",
        description: queued
          ? "You're offline — the assessment is saved on this device and will upload automatically when you reconnect."
          : ref
          ? `Reference: ${ref} — write this on the physical form.`
          : isQualityHead
          ? "Quality assessment approved and released to Finance."
          : "Quality assessment sent to the Head of Quality for approval."
      });
      queryClient.invalidateQueries({ queryKey: ['v2-pending-quality'] });
      if (!queued) {
        notifyTeams(
          "trade",
          `Quality Assessment Completed — Batch ${lot.batch_number}`,
          `Supplier: ${lot.supplier_name ?? ""}\nCoffee: ${lot.coffee_type ?? ""}\nQuantity: ${lot.kilograms ?? ""} kg\nMoisture: ${assessment?.moisture ?? ""}%\nG1: ${assessment?.group1_defects ?? ""}% | G2: ${assessment?.group2_defects ?? ""}%\nOutturn: ${assessment?.outturn ?? ""}%\nSuggested Price: UGX ${Number(assessment?.suggested_price ?? 0).toLocaleString()}\nStatus: ${isQualityHead ? "Approved — Ready for Finance" : "Awaiting Head of Quality approval"}\nAssessed by: ${employee?.name ?? employee?.email ?? ""}${ref ? `\nRef: ${ref}` : ""}`,
        );
      }
      // Stay on page only when there's a ref to copy
      if (queued || !ref) navigate('/v2/quality');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const rejectLot = useMutation({
    mutationFn: async (data: AssessmentForm) => {
      // Create a quality assessment record with rejection — include all quality data and suggested price
      // Rejections skip the Quality Manager and go straight to the Admin rejected-lots queue
      const rejectSnapshot = await snapshotFromReadings({
        moisture: data.moisture_content,
        group1_defects: data.group1_percentage,
        group2_defects: data.group2_percentage,
        pods: data.pods_percentage,
        husks: data.husks_percentage,
        fm: data.fm_percentage,
        robusta_in_arabica: data.robusta_in_arabica_percentage,
      }, lot.coffee_type);
      const { data: assessment, error: assessmentError } = await supabase
        .from('quality_assessments')
        .insert({
          ...(rejectSnapshot || {}),
          store_record_id: lot.id,
          batch_number: lot.batch_number,
          assessed_by: employee?.email || '',
          physical_assessment_by: data.physical_assessment_by,
          form_number: data.form_number?.trim() || null,
          system_assessment_by: employee?.name || employee?.email || '',
          date_assessed: new Date().toISOString().split('T')[0],
          moisture: data.moisture_content,
          group1_defects: data.group1_percentage,
          group2_defects: data.group2_percentage,
          pods: data.pods_percentage,
          husks: data.husks_percentage,
          fm: data.fm_percentage,
          outturn: data.outturn_percentage,
          suggested_price: data.unit_price_ugx,
          comments: data.comments,
          status: 'rejected',
          qm_original_price: data.unit_price_ugx,
          reject_final: true
        } as any)
        .select()
        .single();
      if (assessmentError) throw assessmentError;
      const { error: statusError } = await supabase
        .from('coffee_records')
        .update({ status: 'QUALITY_REJECTED' })
        .eq('id', lot.id);
      if (statusError) throw new Error(`The rejected assessment was saved, but the delivery status could not be updated: ${statusError.message}`);
      return assessment;
    },
    onSuccess: (assessment: any) => {
      trackTaskCompletion('quality rejection');
      const ref = assessment?.assessment_ref;
      if (ref) setGeneratedRef(ref);
      toast({
        title: isQualityHead ? "Lot Rejected — Sent to Admin" : "Lot Rejected — Sent to Head of Quality",
        description: ref
          ? `Reference: ${ref} — write this on the physical form.`
          : "Lot rejected with quality data and suggested price sent to admin for review"
      });
      queryClient.invalidateQueries({ queryKey: ['v2-pending-quality'] });
      if (!ref) navigate('/v2/quality');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const onSubmit = (data: AssessmentForm) => {
    if (!data.physical_assessment_by?.trim()) {
      toast({
        title: "Physical Assessor Required",
        description: "Please enter the name of the person who did the physical assessment.",
        variant: "destructive"
      });
      return;
    }
    if (!data.form_number?.trim()) {
      toast({
        title: "Form Number Required",
        description: "Enter the printed form number (e.g. GAC QA 0001) used for this physical analysis.",
        variant: "destructive"
      });
      return;
    }
    submitForPricing.mutate(data);
  };

  const handleReject = handleSubmit((data: AssessmentForm) => {
    if (!data.physical_assessment_by?.trim()) {
      toast({
        title: "Physical Assessor Required",
        description: "Please enter the name of the person who did the physical assessment.",
        variant: "destructive"
      });
      return;
    }
    if (!data.form_number?.trim()) {
      toast({
        title: "Form Number Required",
        description: "Enter the printed form number (e.g. GAC QA 0001) used for this physical analysis.",
        variant: "destructive"
      });
      return;
    }
    if (!data.comments) {
      toast({
        title: "Comments Required",
        description: "Please provide rejection comments",
        variant: "destructive"
      });
      return;
    }
    if (!data.unit_price_ugx || data.unit_price_ugx <= 0) {
      toast({
        title: "Suggested Price Required",
        description: "Enter a Unit Price (UGX/kg) recommendation so Admin can review the lot for discretionary purchase.",
        variant: "destructive"
      });
      return;
    }
    rejectLot.mutate(data);
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Alert>
        <AlertDescription>
          Fill in the quality parameters below. All percentages should total to 100%.
        </AlertDescription>
      </Alert>

      {/* Reference shown after successful submission */}
      {generatedRef && (
        <Alert className="border-green-500/50 bg-green-500/10">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription>
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <strong>Assessment Reference:</strong>{' '}
                <span className="font-mono text-lg text-green-700 dark:text-green-400">{generatedRef}</span>
                <p className="text-xs mt-1">Copy this and write it on the physical assessment form.</p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedRef);
                    toast({ title: "Copied", description: `${generatedRef} copied to clipboard` });
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" /> Copy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate('/v2/quality')}
                >
                  Done
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Assessor identification */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg border bg-muted/30">
        <div>
          <Label htmlFor="physical_assessment_by">Physical Assessment By *</Label>
          <input type="hidden" {...register('physical_assessment_by', { required: true })} />
          <EmployeeCombobox
            id="physical_assessment_by"
            value={watch('physical_assessment_by') || ''}
            onChange={(name) => setValue('physical_assessment_by', name, { shouldValidate: true, shouldDirty: true })}
            placeholder="Select employee who did physical analysis..."
          />
          <p className="text-xs text-muted-foreground mt-1">
            Person who performed the lab/physical analysis
          </p>
        </div>
        <div>
          <Label>System Assessment By</Label>
          <Input
            type="text"
            value={employee?.name || employee?.email || ''}
            disabled
            className="bg-muted"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Auto-filled with your account (you are entering the results)
          </p>
        </div>
        <div>
          <Label htmlFor="form_number">Physical Form Number *</Label>
          <Input
            id="form_number"
            type="text"
            placeholder="GAC QA 0001"
            {...register('form_number', { required: true })}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Number printed on the physical quality analysis form
          </p>
        </div>
      </div>

      {/* Auto-rejection warning for Arabica */}
      {shouldAutoReject && (
        <Alert variant="destructive">
          <XCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Auto-Rejection:</strong> This lot will be rejected because{' '}
            {rejectionReason}
          </AlertDescription>
        </Alert>
      )}

      {/* Quality Parameters */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="moisture_content">Moisture Content (%) *</Label>
          <Input
            id="moisture_content"
            type="number"
            step="0.1"
            {...register('moisture_content', { required: true, min: 0, max: 100 })}
          />
        </div>

        <div>
          <Label htmlFor="outturn_percentage">Outturn (%) *</Label>
          <Input
            id="outturn_percentage"
            type="number"
            step="0.1"
            {...register('outturn_percentage', { required: true, min: 0, max: 100 })}
          />
        </div>

        {/* Robusta in Arabica field - only for Arabica coffee */}
        {isArabica && (
          <div>
            <Label htmlFor="robusta_in_arabica_percentage">
              Robusta in Arabica (%) *
              <span className="text-xs text-muted-foreground ml-1">(max 3%)</span>
            </Label>
            <Input
              id="robusta_in_arabica_percentage"
              type="number"
              step="0.1"
              className={robustaPercentage > 3 ? 'border-destructive' : ''}
              {...register('robusta_in_arabica_percentage', { required: isArabica, min: 0, max: 100 })}
            />
            {robustaPercentage > 3 && (
              <p className="text-xs text-destructive mt-1">Exceeds 3% limit - coffee will be rejected</p>
            )}
          </div>
        )}

        <div>
          <Label htmlFor="group1_percentage">
            Group 1 (%) *
            <span className="text-xs text-muted-foreground ml-1">(max 14%)</span>
          </Label>
          <Input
            id="group1_percentage"
            type="number"
            step="0.1"
            className={g1Percentage > 14 ? 'border-destructive' : ''}
            {...register('group1_percentage', { required: true, min: 0, max: 100 })}
          />
          {g1Percentage > 14 && (
            <p className="text-xs text-destructive mt-1">Exceeds 14% limit - coffee will be rejected</p>
          )}
        </div>

        <div>
          <Label htmlFor="group2_percentage">Group 2 (%) *</Label>
          <Input
            id="group2_percentage"
            type="number"
            step="0.1"
            {...register('group2_percentage', { required: true, min: 0, max: 100 })}
          />
        </div>

        <div>
          <Label htmlFor="pods_percentage">Pods (%) *</Label>
          <Input
            id="pods_percentage"
            type="number"
            step="0.1"
            {...register('pods_percentage', { required: true, min: 0, max: 100 })}
          />
        </div>

        <div>
          <Label htmlFor="husks_percentage">Husks (%) *</Label>
          <Input
            id="husks_percentage"
            type="number"
            step="0.1"
            {...register('husks_percentage', { required: true, min: 0, max: 100 })}
          />
        </div>

        <div>
          <Label htmlFor="fm_percentage">Foreign Matter (%) *</Label>
          <Input
            id="fm_percentage"
            type="number"
            step="0.1"
            {...register('fm_percentage', { required: true, min: 0, max: 100 })}
          />
        </div>
      </div>

      {/* Pricing */}
      <div className="grid grid-cols-2 gap-4 pt-4 border-t">
        <div>
          <Label htmlFor="quantity_kg">Quantity (kg) *</Label>
          <Input
            id="quantity_kg"
            type="number"
            step="0.01"
            {...register('quantity_kg', { required: true, min: 0 })}
          />
          <p className="text-xs text-muted-foreground mt-1">
            Adjust if rejecting some quantity
          </p>
        </div>

        <div>
          <Label htmlFor="unit_price_ugx">Unit Price (UGX/kg) *</Label>
          <Input
            id="unit_price_ugx"
            type="number"
            step="1"
            {...register('unit_price_ugx', { required: true, min: 0 })}
          />
        </div>
      </div>

      {/* Comments */}
      <div>
        <Label htmlFor="comments">Comments / Remarks</Label>
        <Textarea
          id="comments"
          {...register('comments')}
          rows={4}
          placeholder="Add any quality notes or observations..."
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-4 border-t">
        <Button
          type="button"
          variant="destructive"
          onClick={handleReject}
          disabled={submitForPricing.isPending || rejectLot.isPending}
        >
          {rejectLot.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <XCircle className="mr-2 h-4 w-4" />
          Reject & Send to Admin
        </Button>
        <Button
          type="submit"
          disabled={submitForPricing.isPending || rejectLot.isPending || shouldAutoReject}
          title={shouldAutoReject ? 'Cannot approve - quality thresholds exceeded' : ''}
        >
          {submitForPricing.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <CheckCircle className="mr-2 h-4 w-4" />
          Submit for Admin Pricing
        </Button>
      </div>
    </form>
  );
};

export default QualityAssessmentForm;
