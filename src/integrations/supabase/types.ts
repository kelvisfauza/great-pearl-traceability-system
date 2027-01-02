export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      absence_appeals: {
        Row: {
          appeal_reason: string | null
          appeal_status: string
          appeal_submitted_at: string | null
          created_at: string
          deduction_amount: number
          deduction_date: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          ledger_reference: string
          reason: string | null
          refund_ledger_reference: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sms_sent: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appeal_reason?: string | null
          appeal_status?: string
          appeal_submitted_at?: string | null
          created_at?: string
          deduction_amount?: number
          deduction_date: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          ledger_reference: string
          reason?: string | null
          refund_ledger_reference?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sms_sent?: boolean | null
          updated_at?: string
        }
        Update: {
          appeal_reason?: string | null
          appeal_status?: string
          appeal_submitted_at?: string | null
          created_at?: string
          deduction_amount?: number
          deduction_date?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          ledger_reference?: string
          reason?: string | null
          refund_ledger_reference?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sms_sent?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      admin_approval_codes: {
        Row: {
          amount: number | null
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          ledger_reference: string | null
          payout_error: string | null
          payout_reference: string | null
          payout_status: string | null
          phone: string | null
          requested_by: string
          requested_by_email: string | null
          target_id: string
          target_type: string
          updated_at: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at?: string
          id?: string
          ledger_reference?: string | null
          payout_error?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          phone?: string | null
          requested_by: string
          requested_by_email?: string | null
          target_id: string
          target_type: string
          updated_at?: string
          used_at?: string | null
        }
        Update: {
          amount?: number | null
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          ledger_reference?: string | null
          payout_error?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          phone?: string | null
          requested_by?: string
          requested_by_email?: string | null
          target_id?: string
          target_type?: string
          updated_at?: string
          used_at?: string | null
        }
        Relationships: []
      }
      admin_initiated_withdrawals: {
        Row: {
          amount: number
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          initiated_by: string
          initiated_by_name: string
          ledger_reference: string | null
          pin_code: string
          pin_expires_at: string
          reason: string
          status: string
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          initiated_by: string
          initiated_by_name: string
          ledger_reference?: string | null
          pin_code: string
          pin_expires_at: string
          reason: string
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          initiated_by?: string
          initiated_by_name?: string
          ledger_reference?: string | null
          pin_code?: string
          pin_expires_at?: string
          reason?: string
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      admin_wallet_operations: {
        Row: {
          allow_overdraft: boolean
          amount: number
          approved_at: string | null
          approved_by: string | null
          approved_by_email: string | null
          approved_by_name: string | null
          confirmation_method: string
          created_at: string
          destination_email: string | null
          destination_name: string | null
          destination_phone: string | null
          destination_user_id: string | null
          executed_at: string | null
          execution_error: string | null
          finance_released_at: string | null
          finance_released_by_email: string | null
          finance_released_by_name: string | null
          gateway_reference: string | null
          id: string
          initiated_by: string
          initiated_by_email: string
          initiated_by_name: string | null
          ledger_reference: string | null
          metadata: NonNullable<Json>
          operation_type: string
          otp_attempts: number
          otp_confirmed_at: string | null
          otp_confirmed_by: string | null
          otp_expires_at: string | null
          otp_hash: string | null
          overdraft_access_fee: number
          payout_provider: string | null
          reason: string
          rejected_reason: string | null
          service_fee: number
          status: string
          target_email: string
          target_name: string | null
          target_phone: string | null
          target_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_overdraft?: boolean
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          approved_by_name?: string | null
          confirmation_method?: string
          created_at?: string
          destination_email?: string | null
          destination_name?: string | null
          destination_phone?: string | null
          destination_user_id?: string | null
          executed_at?: string | null
          execution_error?: string | null
          finance_released_at?: string | null
          finance_released_by_email?: string | null
          finance_released_by_name?: string | null
          gateway_reference?: string | null
          id?: string
          initiated_by: string
          initiated_by_email: string
          initiated_by_name?: string | null
          ledger_reference?: string | null
          metadata?: NonNullable<Json>
          operation_type: string
          otp_attempts?: number
          otp_confirmed_at?: string | null
          otp_confirmed_by?: string | null
          otp_expires_at?: string | null
          otp_hash?: string | null
          overdraft_access_fee?: number
          payout_provider?: string | null
          reason: string
          rejected_reason?: string | null
          service_fee?: number
          status?: string
          target_email: string
          target_name?: string | null
          target_phone?: string | null
          target_user_id: string
          updated_at?: string
        }
        Update: {
          allow_overdraft?: boolean
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          approved_by_name?: string | null
          confirmation_method?: string
          created_at?: string
          destination_email?: string | null
          destination_name?: string | null
          destination_phone?: string | null
          destination_user_id?: string | null
          executed_at?: string | null
          execution_error?: string | null
          finance_released_at?: string | null
          finance_released_by_email?: string | null
          finance_released_by_name?: string | null
          gateway_reference?: string | null
          id?: string
          initiated_by?: string
          initiated_by_email?: string
          initiated_by_name?: string | null
          ledger_reference?: string | null
          metadata?: NonNullable<Json>
          operation_type?: string
          otp_attempts?: number
          otp_confirmed_at?: string | null
          otp_confirmed_by?: string | null
          otp_expires_at?: string | null
          otp_hash?: string | null
          overdraft_access_fee?: number
          payout_provider?: string | null
          reason?: string
          rejected_reason?: string | null
          service_fee?: number
          status?: string
          target_email?: string
          target_name?: string | null
          target_phone?: string | null
          target_user_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      advance_recoveries: {
        Row: {
          advance_id: string
          created_at: string
          id: string
          payment_id: string
          recovered_ugx: number
        }
        ComputedFields: never
        Insert: {
          advance_id: string
          created_at?: string
          id?: string
          payment_id: string
          recovered_ugx: number
        }
        Update: {
          advance_id?: string
          created_at?: string
          id?: string
          payment_id?: string
          recovered_ugx?: number
        }
        Relationships: [
          {
            foreignKeyName: "advance_recoveries_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "supplier_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_recoveries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_recoveries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments_report"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_payment_slips: {
        Row: {
          created_at: string
          id: string
          issued_at: string
          issued_by: string
          slip_number: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          issued_at?: string
          issued_by?: string
          slip_number: string
        }
        Update: {
          created_at?: string
          id?: string
          issued_at?: string
          issued_by?: string
          slip_number?: string
        }
        Relationships: []
      }
      airtime_batch_items: {
        Row: {
          amount: number
          batch_id: string
          created_at: string
          department: string | null
          employee_email: string
          employee_name: string
          error_message: string | null
          id: string
          included: boolean
          paid_at: string | null
          payment_status: string
          phone: string
          tier: string
          updated_at: string
          yo_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          batch_id: string
          created_at?: string
          department?: string | null
          employee_email: string
          employee_name: string
          error_message?: string | null
          id?: string
          included?: boolean
          paid_at?: string | null
          payment_status?: string
          phone: string
          tier?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Update: {
          amount?: number
          batch_id?: string
          created_at?: string
          department?: string | null
          employee_email?: string
          employee_name?: string
          error_message?: string | null
          id?: string
          included?: boolean
          paid_at?: string | null
          payment_status?: string
          phone?: string
          tier?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airtime_batch_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "airtime_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      airtime_batches: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          id: string
          month_year: string
          notes: string | null
          recipient_count: number
          sent_at: string | null
          status: string
          title: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          month_year: string
          notes?: string | null
          recipient_count?: number
          sent_at?: string | null
          status?: string
          title?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          month_year?: string
          notes?: string | null
          recipient_count?: number
          sent_at?: string | null
          status?: string
          title?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          created_at: string
          created_by: string
          id: string
          message: string
          priority: string
          recipients_count: number | null
          send_sms: boolean
          sent_at: string | null
          sms_sent_count: number | null
          status: string
          target_departments: string[] | null
          target_roles: string[] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          message: string
          priority?: string
          recipients_count?: number | null
          send_sms?: boolean
          sent_at?: string | null
          sms_sent_count?: number | null
          status?: string
          target_departments?: string[] | null
          target_roles?: string[] | null
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          message?: string
          priority?: string
          recipients_count?: number | null
          send_sms?: boolean
          sent_at?: string | null
          sms_sent_count?: number | null
          status?: string
          target_departments?: string[] | null
          target_roles?: string[] | null
          title?: string
        }
        Relationships: []
      }
      approval_requests: {
        Row: {
          admin_approved: boolean | null
          admin_approved_1: boolean | null
          admin_approved_1_at: string | null
          admin_approved_1_by: string | null
          admin_approved_2: boolean | null
          admin_approved_2_at: string | null
          admin_approved_2_by: string | null
          admin_approved_at: string | null
          admin_approved_by: string | null
          admin_comments: string | null
          admin_final_approval: boolean | null
          admin_final_approval_at: string | null
          admin_final_approval_by: string | null
          amount: number
          approval_notes: string | null
          approval_stage: string | null
          created_at: string
          daterequested: string
          department: string
          description: string
          details: Json | null
          disbursement_account_name: string | null
          disbursement_account_number: string | null
          disbursement_bank_name: string | null
          disbursement_method: string | null
          disbursement_phone: string | null
          finance_approved: boolean | null
          finance_approved_at: string | null
          finance_approved_by: string | null
          finance_review_at: string | null
          finance_review_by: string | null
          finance_reviewed: boolean | null
          id: string
          payment_method: string | null
          payout_attempted_at: string | null
          payout_completed_at: string | null
          payout_error: string | null
          payout_phone: string | null
          payout_provider: string | null
          payout_ref: string | null
          payout_status: string | null
          priority: string
          rejection_comments: string | null
          rejection_reason: string | null
          requestedby: string
          requestedby_name: string | null
          requestedby_position: string | null
          requires_three_approvals: boolean | null
          status: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_approved?: boolean | null
          admin_approved_1?: boolean | null
          admin_approved_1_at?: string | null
          admin_approved_1_by?: string | null
          admin_approved_2?: boolean | null
          admin_approved_2_at?: string | null
          admin_approved_2_by?: string | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          admin_comments?: string | null
          admin_final_approval?: boolean | null
          admin_final_approval_at?: string | null
          admin_final_approval_by?: string | null
          amount: number
          approval_notes?: string | null
          approval_stage?: string | null
          created_at?: string
          daterequested: string
          department: string
          description: string
          details?: Json | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved?: boolean | null
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_review_at?: string | null
          finance_review_by?: string | null
          finance_reviewed?: boolean | null
          id?: string
          payment_method?: string | null
          payout_attempted_at?: string | null
          payout_completed_at?: string | null
          payout_error?: string | null
          payout_phone?: string | null
          payout_provider?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          priority?: string
          rejection_comments?: string | null
          rejection_reason?: string | null
          requestedby: string
          requestedby_name?: string | null
          requestedby_position?: string | null
          requires_three_approvals?: boolean | null
          status?: string
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          admin_approved?: boolean | null
          admin_approved_1?: boolean | null
          admin_approved_1_at?: string | null
          admin_approved_1_by?: string | null
          admin_approved_2?: boolean | null
          admin_approved_2_at?: string | null
          admin_approved_2_by?: string | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          admin_comments?: string | null
          admin_final_approval?: boolean | null
          admin_final_approval_at?: string | null
          admin_final_approval_by?: string | null
          amount?: number
          approval_notes?: string | null
          approval_stage?: string | null
          created_at?: string
          daterequested?: string
          department?: string
          description?: string
          details?: Json | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved?: boolean | null
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_review_at?: string | null
          finance_review_by?: string | null
          finance_reviewed?: boolean | null
          id?: string
          payment_method?: string | null
          payout_attempted_at?: string | null
          payout_completed_at?: string | null
          payout_error?: string | null
          payout_phone?: string | null
          payout_provider?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          priority?: string
          rejection_comments?: string | null
          rejection_reason?: string | null
          requestedby?: string
          requestedby_name?: string | null
          requestedby_position?: string | null
          requires_three_approvals?: boolean | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      attendance: {
        Row: {
          created_at: string | null
          date: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          is_locked: boolean | null
          locked_at: string | null
          locked_by: string | null
          marked_at: string | null
          marked_by: string
          notes: string | null
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          date: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          is_locked?: boolean | null
          locked_at?: string | null
          locked_by?: string | null
          marked_at?: string | null
          marked_by: string
          notes?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          date?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          is_locked?: boolean | null
          locked_at?: string | null
          locked_by?: string | null
          marked_at?: string | null
          marked_by?: string
          notes?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      attendance_import_batches: {
        Row: {
          created_at: string
          file_name: string
          id: string
          notes: string | null
          period_end: string | null
          period_start: string | null
          status: string
          total_rows: number
          updated_at: string
          uploaded_by: string
          uploaded_by_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string
          total_rows?: number
          updated_at?: string
          uploaded_by: string
          uploaded_by_id?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          notes?: string | null
          period_end?: string | null
          period_start?: string | null
          status?: string
          total_rows?: number
          updated_at?: string
          uploaded_by?: string
          uploaded_by_id?: string | null
        }
        Relationships: []
      }
      attendance_import_rows: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          arrival_time: string | null
          assumed_arrival: boolean
          assumed_departure: boolean
          attendance_status: string
          batch_id: string
          created_at: string
          departure_time: string | null
          device_name: string | null
          device_user_id: string | null
          edited: boolean
          employee_email: string | null
          employee_id: string
          employee_name: string
          existing_arrival: string | null
          existing_departure: string | null
          existing_status: string | null
          has_existing: boolean
          id: string
          notes: string | null
          punches: string | null
          record_date: string
          row_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          arrival_time?: string | null
          assumed_arrival?: boolean
          assumed_departure?: boolean
          attendance_status?: string
          batch_id: string
          created_at?: string
          departure_time?: string | null
          device_name?: string | null
          device_user_id?: string | null
          edited?: boolean
          employee_email?: string | null
          employee_id: string
          employee_name: string
          existing_arrival?: string | null
          existing_departure?: string | null
          existing_status?: string | null
          has_existing?: boolean
          id?: string
          notes?: string | null
          punches?: string | null
          record_date: string
          row_status?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          arrival_time?: string | null
          assumed_arrival?: boolean
          assumed_departure?: boolean
          attendance_status?: string
          batch_id?: string
          created_at?: string
          departure_time?: string | null
          device_name?: string | null
          device_user_id?: string | null
          edited?: boolean
          employee_email?: string | null
          employee_id?: string
          employee_name?: string
          existing_arrival?: string | null
          existing_departure?: string | null
          existing_status?: string | null
          has_existing?: boolean
          id?: string
          notes?: string | null
          punches?: string | null
          record_date?: string
          row_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_import_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "attendance_import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_time_records: {
        Row: {
          arrival_time: string | null
          created_at: string
          departure_time: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          is_late: boolean | null
          is_overtime: boolean | null
          late_minutes: number | null
          notes: string | null
          overtime_minutes: number | null
          record_date: string
          recorded_by: string
          standard_end: string
          standard_start: string
          status: string
          support_document_name: string | null
          support_document_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrival_time?: string | null
          created_at?: string
          departure_time?: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          is_late?: never
          is_overtime?: never
          late_minutes?: never
          notes?: string | null
          overtime_minutes?: never
          record_date?: string
          recorded_by: string
          standard_end?: string
          standard_start?: string
          status?: string
          support_document_name?: string | null
          support_document_url?: string | null
          updated_at?: string
        }
        Update: {
          arrival_time?: string | null
          created_at?: string
          departure_time?: string | null
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          is_late?: never
          is_overtime?: never
          late_minutes?: never
          notes?: string | null
          overtime_minutes?: never
          record_date?: string
          recorded_by?: string
          standard_end?: string
          standard_start?: string
          status?: string
          support_document_name?: string | null
          support_document_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          department: string | null
          id: string
          performed_by: string
          reason: string | null
          record_data: Json | null
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          department?: string | null
          id?: string
          performed_by: string
          reason?: string | null
          record_data?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          created_at?: string
          department?: string | null
          id?: string
          performed_by?: string
          reason?: string | null
          record_data?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      balance_check_log: {
        Row: {
          check_date: string
          created_at: string
          fee_charged: number
          id: string
          reference: string | null
          user_email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_date?: string
          created_at?: string
          fee_charged?: number
          id?: string
          reference?: string | null
          user_email?: string | null
          user_id: string
        }
        Update: {
          check_date?: string
          created_at?: string
          fee_charged?: number
          id?: string
          reference?: string | null
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      bank_deposit_requests: {
        Row: {
          account_name: string
          account_number: string
          admin_approved_at: string | null
          admin_approved_by: string | null
          amount: number
          bank_name: string
          branch: string | null
          created_at: string
          employee_email: string
          employee_name: string | null
          fee: number
          final_approved_at: string | null
          final_approved_by: string | null
          id: string
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_reference: string | null
          reference: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          total_deducted: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name: string
          account_number: string
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount: number
          bank_name: string
          branch?: string | null
          created_at?: string
          employee_email: string
          employee_name?: string | null
          fee?: number
          final_approved_at?: string | null
          final_approved_by?: string | null
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_reference?: string | null
          reference: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          total_deducted?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          account_name?: string
          account_number?: string
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount?: number
          bank_name?: string
          branch?: string | null
          created_at?: string
          employee_email?: string
          employee_name?: string | null
          fee?: number
          final_approved_at?: string | null
          final_approved_by?: string | null
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_reference?: string | null
          reference?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          total_deducted?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      batch_number_counters: {
        Row: {
          created_at: string
          date_prefix: string
          last_seq: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_prefix: string
          last_seq?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          date_prefix?: string
          last_seq?: number
          updated_at?: string
        }
        Relationships: []
      }
      biometric_credentials: {
        Row: {
          created_at: string | null
          credential_id: string
          email: string
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          credential_id: string
          email: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          credential_id?: string
          email?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      birthday_rewards: {
        Row: {
          amount: number
          birthday_year: number
          created_at: string
          email_sent: boolean
          employee_email: string
          employee_id: string | null
          employee_name: string
          id: string
          ledger_reference: string | null
          sms_sent: boolean
        }
        ComputedFields: never
        Insert: {
          amount?: number
          birthday_year: number
          created_at?: string
          email_sent?: boolean
          employee_email: string
          employee_id?: string | null
          employee_name: string
          id?: string
          ledger_reference?: string | null
          sms_sent?: boolean
        }
        Update: {
          amount?: number
          birthday_year?: number
          created_at?: string
          email_sent?: boolean
          employee_email?: string
          employee_id?: string | null
          employee_name?: string
          id?: string
          ledger_reference?: string | null
          sms_sent?: boolean
        }
        Relationships: []
      }
      birthday_wishes: {
        Row: {
          birthday_year: number
          created_at: string
          id: string
          recipient_employee_id: string
          seen_at: string | null
          sender_employee_id: string
          sender_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birthday_year: number
          created_at?: string
          id?: string
          recipient_employee_id: string
          seen_at?: string | null
          sender_employee_id: string
          sender_name: string
          updated_at?: string
        }
        Update: {
          birthday_year?: number
          created_at?: string
          id?: string
          recipient_employee_id?: string
          seen_at?: string | null
          sender_employee_id?: string
          sender_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "birthday_wishes_recipient_employee_id_fkey"
            columns: ["recipient_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_wishes_recipient_employee_id_fkey"
            columns: ["recipient_employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_wishes_recipient_employee_id_fkey"
            columns: ["recipient_employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_wishes_sender_employee_id_fkey"
            columns: ["sender_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_wishes_sender_employee_id_fkey"
            columns: ["sender_employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_wishes_sender_employee_id_fkey"
            columns: ["sender_employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      bonuses: {
        Row: {
          allocated_at: string
          allocated_by: string
          amount: number
          claimed_at: string | null
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          reason: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocated_at?: string
          allocated_by: string
          amount: number
          claimed_at?: string | null
          created_at?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          reason: string
          status?: string
          updated_at?: string
        }
        Update: {
          allocated_at?: string
          allocated_by?: string
          amount?: number
          claimed_at?: string | null
          created_at?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          reason?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      broadcast_communications: {
        Row: {
          audience: string
          channels: string[]
          created_at: string
          created_by_email: string | null
          created_by_name: string | null
          email_recipients: number
          emails_failed: number
          emails_sent: number
          id: string
          message: string
          sms_failed: number
          sms_recipients: number
          sms_sent: number
          status: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          channels?: string[]
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          email_recipients?: number
          emails_failed?: number
          emails_sent?: number
          id?: string
          message: string
          sms_failed?: number
          sms_recipients?: number
          sms_sent?: number
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          audience?: string
          channels?: string[]
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          email_recipients?: number
          emails_failed?: number
          emails_sent?: number
          id?: string
          message?: string
          sms_failed?: number
          sms_recipients?: number
          sms_sent?: number
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      budget_allocations: {
        Row: {
          allocated_amount: number
          allocated_by: string | null
          category: string
          created_at: string
          description: string | null
          employee_id: string
          id: string
          notes: string | null
          season_id: string | null
          spent_amount: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocated_amount?: number
          allocated_by?: string | null
          category: string
          created_at?: string
          description?: string | null
          employee_id: string
          id?: string
          notes?: string | null
          season_id?: string | null
          spent_amount?: number
          status?: string
          updated_at?: string
        }
        Update: {
          allocated_amount?: number
          allocated_by?: string | null
          category?: string
          created_at?: string
          description?: string | null
          employee_id?: string
          id?: string
          notes?: string | null
          season_id?: string | null
          spent_amount?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_allocations_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "budget_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_ledger_entries: {
        Row: {
          allocation_id: string | null
          amount: number
          balance_after: number
          created_at: string
          created_by: string | null
          description: string | null
          employee_id: string
          entry_type: string
          id: string
          metadata: NonNullable<Json>
          reference_id: string | null
        }
        ComputedFields: never
        Insert: {
          allocation_id?: string | null
          amount: number
          balance_after: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id: string
          entry_type: string
          id?: string
          metadata?: NonNullable<Json>
          reference_id?: string | null
        }
        Update: {
          allocation_id?: string | null
          amount?: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          employee_id?: string
          entry_type?: string
          id?: string
          metadata?: NonNullable<Json>
          reference_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_ledger_entries_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "budget_allocations"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_seasons: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          name: string
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          name: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          name?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      budget_withdrawal_requests: {
        Row: {
          allocation_id: string
          amount: number
          completed_at: string | null
          created_at: string
          employee_id: string
          first_approved_at: string | null
          first_approver_id: string | null
          id: string
          payout_mode: string
          payout_reference: string | null
          payout_status: string | null
          provider: string | null
          reason: string
          receipt_url: string | null
          recipient_name: string
          recipient_phone: string | null
          rejection_reason: string | null
          second_approved_at: string | null
          second_approver_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocation_id: string
          amount: number
          completed_at?: string | null
          created_at?: string
          employee_id: string
          first_approved_at?: string | null
          first_approver_id?: string | null
          id?: string
          payout_mode: string
          payout_reference?: string | null
          payout_status?: string | null
          provider?: string | null
          reason: string
          receipt_url?: string | null
          recipient_name: string
          recipient_phone?: string | null
          rejection_reason?: string | null
          second_approved_at?: string | null
          second_approver_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          allocation_id?: string
          amount?: number
          completed_at?: string | null
          created_at?: string
          employee_id?: string
          first_approved_at?: string | null
          first_approver_id?: string | null
          id?: string
          payout_mode?: string
          payout_reference?: string | null
          payout_status?: string | null
          provider?: string | null
          reason?: string
          receipt_url?: string | null
          recipient_name?: string
          recipient_phone?: string | null
          rejection_reason?: string | null
          second_approved_at?: string | null
          second_approver_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_withdrawal_requests_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "budget_allocations"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contracts: {
        Row: {
          allocated_quantity: number
          buyer_address: string | null
          buyer_name: string
          buyer_phone: string | null
          buyer_ref: string | null
          contract_ref: string
          created_at: string
          created_by: string | null
          delivery_period_end: string | null
          delivery_period_start: string | null
          delivery_terms: string | null
          document_name: string | null
          document_path: string | null
          id: string
          notes: string | null
          packaging: string | null
          price_per_kg: number
          quality: string
          quality_terms: string | null
          seller_name: string | null
          signed: boolean
          signed_at: string | null
          status: string
          total_quantity: number
          updated_at: string
          weight_basis: string | null
        }
        ComputedFields: never
        Insert: {
          allocated_quantity?: number
          buyer_address?: string | null
          buyer_name: string
          buyer_phone?: string | null
          buyer_ref?: string | null
          contract_ref: string
          created_at?: string
          created_by?: string | null
          delivery_period_end?: string | null
          delivery_period_start?: string | null
          delivery_terms?: string | null
          document_name?: string | null
          document_path?: string | null
          id?: string
          notes?: string | null
          packaging?: string | null
          price_per_kg: number
          quality: string
          quality_terms?: string | null
          seller_name?: string | null
          signed?: boolean
          signed_at?: string | null
          status?: string
          total_quantity: number
          updated_at?: string
          weight_basis?: string | null
        }
        Update: {
          allocated_quantity?: number
          buyer_address?: string | null
          buyer_name?: string
          buyer_phone?: string | null
          buyer_ref?: string | null
          contract_ref?: string
          created_at?: string
          created_by?: string | null
          delivery_period_end?: string | null
          delivery_period_start?: string | null
          delivery_terms?: string | null
          document_name?: string | null
          document_path?: string | null
          id?: string
          notes?: string | null
          packaging?: string | null
          price_per_kg?: number
          quality?: string
          quality_terms?: string | null
          seller_name?: string | null
          signed?: boolean
          signed_at?: string | null
          status?: string
          total_quantity?: number
          updated_at?: string
          weight_basis?: string | null
        }
        Relationships: []
      }
      buying_stations: {
        Row: {
          capacity: number
          created_at: string
          current_occupancy: number | null
          id: string
          location: string
          manager_name: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          current_occupancy?: number | null
          id?: string
          location: string
          manager_name: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          current_occupancy?: number | null
          id?: string
          location?: string
          manager_name?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      call_recordings: {
        Row: {
          call_id: string
          created_at: string
          duration_seconds: number
          expires_at: string
          host_id: string
          id: string
          message_id: string | null
          mime_type: string | null
          status: string
          storage_path: string
          transcript: string | null
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          duration_seconds?: number
          expires_at?: string
          host_id: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          status?: string
          storage_path: string
          transcript?: string | null
        }
        Update: {
          call_id?: string
          created_at?: string
          duration_seconds?: number
          expires_at?: string
          host_id?: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          status?: string
          storage_path?: string
          transcript?: string | null
        }
        Relationships: []
      }
      call_sessions: {
        Row: {
          answered_at: string | null
          call_type: string
          callee_id: string
          caller_id: string
          caller_name: string | null
          ended_at: string | null
          id: string
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          call_type: string
          callee_id: string
          caller_id: string
          caller_name?: string | null
          ended_at?: string | null
          id?: string
          started_at?: string
          status?: string
        }
        Update: {
          answered_at?: string | null
          call_type?: string
          callee_id?: string
          caller_id?: string
          caller_name?: string | null
          ended_at?: string | null
          id?: string
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      call_signals: {
        Row: {
          call_id: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          receiver_id: string | null
          sender_id: string
          signal_type: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          receiver_id?: string | null
          sender_id: string
          signal_type: string
        }
        Update: {
          call_id?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          receiver_id?: string | null
          sender_id?: string
          signal_type?: string
        }
        Relationships: []
      }
      chart_of_accounts: {
        Row: {
          account_code: string
          account_name: string
          account_type: string
          category: string | null
          created_at: string
          current_balance: number
          description: string | null
          id: string
          is_active: boolean
          opening_balance: number
          parent_account_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_code: string
          account_name: string
          account_type: string
          category?: string | null
          created_at?: string
          current_balance?: number
          description?: string | null
          id?: string
          is_active?: boolean
          opening_balance?: number
          parent_account_id?: string | null
          updated_at?: string
        }
        Update: {
          account_code?: string
          account_name?: string
          account_type?: string
          category?: string | null
          created_at?: string
          current_balance?: number
          description?: string | null
          id?: string
          is_active?: boolean
          opening_balance?: number
          parent_account_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_of_accounts_parent_account_id_fkey"
            columns: ["parent_account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      chat_preferences: {
        Row: {
          cleared_at: string | null
          conversation_id: string
          muted: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          conversation_id: string
          muted?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          cleared_at?: string | null
          conversation_id?: string
          muted?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_preferences_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversation_list_view"
            referencedColumns: ["conversation_id"]
          },
          {
            foreignKeyName: "chat_preferences_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      cheques: {
        Row: {
          amount: number
          bank_account: string | null
          cheque_number: string
          cleared_date: string | null
          created_at: string
          id: string
          issue_date: string
          notes: string | null
          payee_name: string
          purpose: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bank_account?: string | null
          cheque_number: string
          cleared_date?: string | null
          created_at?: string
          id?: string
          issue_date: string
          notes?: string | null
          payee_name: string
          purpose?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          bank_account?: string | null
          cheque_number?: string
          cleared_date?: string | null
          created_at?: string
          id?: string
          issue_date?: string
          notes?: string | null
          payee_name?: string
          purpose?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      christmas_gift_awards: {
        Row: {
          amount: number
          claimed_at: string | null
          created_at: string
          employee_id: string
          finance_at: string | null
          finance_by: string | null
          id: string
          ledger_id: string | null
          performance_score: number
          reference: string | null
          review_evidence: string
          reviewed_by: string
          reviewed_email: string
          status: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          claimed_at?: string | null
          created_at?: string
          employee_id: string
          finance_at?: string | null
          finance_by?: string | null
          id?: string
          ledger_id?: string | null
          performance_score: number
          reference?: string | null
          review_evidence: string
          reviewed_by: string
          reviewed_email: string
          status?: string
          updated_at?: string
          year?: number
        }
        Update: {
          amount?: number
          claimed_at?: string | null
          created_at?: string
          employee_id?: string
          finance_at?: string | null
          finance_by?: string | null
          id?: string
          ledger_id?: string | null
          performance_score?: number
          reference?: string | null
          review_evidence?: string
          reviewed_by?: string
          reviewed_email?: string
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "christmas_gift_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "christmas_gift_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "christmas_gift_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      christmas_vouchers: {
        Row: {
          christmas_message: string
          claimed_at: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          performance_rank: number
          performance_score: number
          status: string
          voucher_amount: number
          voucher_code: string
          year: number
        }
        ComputedFields: never
        Insert: {
          christmas_message: string
          claimed_at?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          performance_rank: number
          performance_score: number
          status?: string
          voucher_amount: number
          voucher_code?: string
          year?: number
        }
        Update: {
          christmas_message?: string
          claimed_at?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          performance_rank?: number
          performance_score?: number
          status?: string
          voucher_amount?: number
          voucher_code?: string
          year?: number
        }
        Relationships: []
      }
      coffee_booking_deliveries: {
        Row: {
          booking_id: string
          coffee_record_id: string | null
          created_at: string
          created_by: string
          delivered_kg: number
          delivery_date: string
          id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          coffee_record_id?: string | null
          created_at?: string
          created_by: string
          delivered_kg: number
          delivery_date?: string
          id?: string
          notes?: string | null
        }
        Update: {
          booking_id?: string
          coffee_record_id?: string | null
          created_at?: string
          created_by?: string
          delivered_kg?: number
          delivery_date?: string
          id?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coffee_booking_deliveries_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "coffee_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      coffee_bookings: {
        Row: {
          booked_price_per_kg: number
          booked_quantity_kg: number
          booking_date: string
          coffee_type: string
          created_at: string
          created_by: string
          delivered_quantity_kg: number
          expected_delivery_date: string | null
          expiry_date: string
          id: string
          notes: string | null
          remaining_quantity_kg: number | null
          status: string
          supplier_id: string | null
          supplier_name: string
          supplier_phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booked_price_per_kg: number
          booked_quantity_kg: number
          booking_date?: string
          coffee_type: string
          created_at?: string
          created_by: string
          delivered_quantity_kg?: number
          expected_delivery_date?: string | null
          expiry_date: string
          id?: string
          notes?: string | null
          remaining_quantity_kg?: never
          status?: string
          supplier_id?: string | null
          supplier_name: string
          supplier_phone?: string | null
          updated_at?: string
        }
        Update: {
          booked_price_per_kg?: number
          booked_quantity_kg?: number
          booking_date?: string
          coffee_type?: string
          created_at?: string
          created_by?: string
          delivered_quantity_kg?: number
          expected_delivery_date?: string | null
          expiry_date?: string
          id?: string
          notes?: string | null
          remaining_quantity_kg?: never
          status?: string
          supplier_id?: string | null
          supplier_name?: string
          supplier_phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coffee_bookings_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coffee_bookings_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      coffee_records: {
        Row: {
          bags: number
          batch_number: string
          client_op_id: string | null
          coffee_type: string
          created_at: string
          created_by: string | null
          date: string
          discretion_bought: boolean | null
          grn_printed_at: string | null
          grn_printed_by: string | null
          id: string
          kilograms: number
          sample_taken: boolean | null
          sampling_order_id: string | null
          status: string
          supplier_id: string | null
          supplier_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bags: number
          batch_number: string
          client_op_id?: string | null
          coffee_type: string
          created_at?: string
          created_by?: string | null
          date: string
          discretion_bought?: boolean | null
          grn_printed_at?: string | null
          grn_printed_by?: string | null
          id?: string
          kilograms: number
          sample_taken?: boolean | null
          sampling_order_id?: string | null
          status?: string
          supplier_id?: string | null
          supplier_name: string
          updated_at?: string
        }
        Update: {
          bags?: number
          batch_number?: string
          client_op_id?: string | null
          coffee_type?: string
          created_at?: string
          created_by?: string | null
          date?: string
          discretion_bought?: boolean | null
          grn_printed_at?: string | null
          grn_printed_by?: string | null
          id?: string
          kilograms?: number
          sample_taken?: boolean | null
          sampling_order_id?: string | null
          status?: string
          supplier_id?: string | null
          supplier_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coffee_records_sampling_order_id_fkey"
            columns: ["sampling_order_id"]
            isOneToOne: false
            referencedRelation: "quality_sampling_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coffee_records_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coffee_records_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_chat_messages: {
        Row: {
          admin_name: string | null
          admin_user_id: string | null
          body: string
          chat_id: string
          created_at: string
          event: string | null
          id: string
          sender: string
        }
        ComputedFields: never
        Insert: {
          admin_name?: string | null
          admin_user_id?: string | null
          body: string
          chat_id: string
          created_at?: string
          event?: string | null
          id?: string
          sender: string
        }
        Update: {
          admin_name?: string | null
          admin_user_id?: string | null
          body?: string
          chat_id?: string
          created_at?: string
          event?: string | null
          id?: string
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_chat_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "contact_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_chats: {
        Row: {
          close_reason: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          handled_by: string | null
          id: string
          ip_hash: string | null
          last_message_at: string
          last_sender: string
          source: string
          stage: string
          status: string
          summary: string | null
          token_hash: string
          updated_at: string
          visitor_email: string
          visitor_name: string
        }
        ComputedFields: never
        Insert: {
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          last_message_at?: string
          last_sender?: string
          source?: string
          stage?: string
          status?: string
          summary?: string | null
          token_hash: string
          updated_at?: string
          visitor_email: string
          visitor_name: string
        }
        Update: {
          close_reason?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          last_message_at?: string
          last_sender?: string
          source?: string
          stage?: string
          status?: string
          summary?: string | null
          token_hash?: string
          updated_at?: string
          visitor_email?: string
          visitor_name?: string
        }
        Relationships: []
      }
      contract_allocations: {
        Row: {
          allocated_by: string
          allocated_kg: number
          contract_id: string
          created_at: string | null
          id: string
          notes: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          allocated_by: string
          allocated_kg: number
          contract_id: string
          created_at?: string | null
          id?: string
          notes?: string | null
          sale_id: string
        }
        Update: {
          allocated_by?: string
          allocated_kg?: number
          contract_id?: string
          created_at?: string | null
          id?: string
          notes?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_allocations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_allocations_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_approvals: {
        Row: {
          action_type: string
          approved_at: string | null
          approved_by: string | null
          contract_id: string | null
          created_at: string | null
          id: string
          reason: string
          rejection_reason: string | null
          requested_at: string | null
          requested_by: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          approved_at?: string | null
          approved_by?: string | null
          contract_id?: string | null
          created_at?: string | null
          id?: string
          reason: string
          rejection_reason?: string | null
          requested_at?: string | null
          requested_by: string
          status?: string | null
        }
        Update: {
          action_type?: string
          approved_at?: string | null
          approved_by?: string | null
          contract_id?: string | null
          created_at?: string | null
          id?: string
          reason?: string
          rejection_reason?: string | null
          requested_at?: string | null
          requested_by?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_approvals_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "supplier_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_extensions: {
        Row: {
          contract_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          extra_kg: number
          id: string
          new_end_date: string | null
          reason: string
          requested_by: string
          requested_by_uid: string
          signed_document_path: string
          status: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          extra_kg?: number
          id?: string
          new_end_date?: string | null
          reason: string
          requested_by: string
          requested_by_uid: string
          signed_document_path: string
          status?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          extra_kg?: number
          id?: string
          new_end_date?: string | null
          reason?: string
          requested_by?: string
          requested_by_uid?: string
          signed_document_path?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_extensions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_files: {
        Row: {
          buyer: string
          buyer_contract_id: string | null
          buyer_ref: string
          contract_type: string | null
          created_at: string | null
          file_name: string
          file_url: string
          id: string
          status: string
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          buyer: string
          buyer_contract_id?: string | null
          buyer_ref: string
          contract_type?: string | null
          created_at?: string | null
          file_name: string
          file_url: string
          id?: string
          status?: string
          uploaded_at?: string | null
        }
        Update: {
          buyer?: string
          buyer_contract_id?: string | null
          buyer_ref?: string
          contract_type?: string | null
          created_at?: string | null
          file_name?: string
          file_url?: string
          id?: string
          status?: string
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_files_buyer_contract_id_fkey"
            columns: ["buyer_contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_renewal_requests: {
        Row: {
          admin_email: string | null
          admin_notes: string | null
          approved_at: string | null
          bank_account: string | null
          bank_name: string | null
          created_at: string
          current_contract_id: string | null
          emergency_contact: string | null
          employee_email: string
          employee_name: string
          grace_period_until: string | null
          hr_responded_at: string | null
          hr_responded_by: string | null
          hr_response: string | null
          id: string
          negotiation_notes: string | null
          new_contract_id: string | null
          nssf_number: string | null
          pdf_url: string | null
          policy_acknowledged: boolean
          reason: string
          rejected_at: string | null
          requested_months: number
          requested_other_terms: string | null
          requested_position: string | null
          requested_role_changes: string | null
          requested_salary: number | null
          signature: string
          status: string
          tin_number: string | null
          updated_at: string
          updated_phone: string | null
        }
        ComputedFields: never
        Insert: {
          admin_email?: string | null
          admin_notes?: string | null
          approved_at?: string | null
          bank_account?: string | null
          bank_name?: string | null
          created_at?: string
          current_contract_id?: string | null
          emergency_contact?: string | null
          employee_email: string
          employee_name: string
          grace_period_until?: string | null
          hr_responded_at?: string | null
          hr_responded_by?: string | null
          hr_response?: string | null
          id?: string
          negotiation_notes?: string | null
          new_contract_id?: string | null
          nssf_number?: string | null
          pdf_url?: string | null
          policy_acknowledged?: boolean
          reason: string
          rejected_at?: string | null
          requested_months: number
          requested_other_terms?: string | null
          requested_position?: string | null
          requested_role_changes?: string | null
          requested_salary?: number | null
          signature: string
          status?: string
          tin_number?: string | null
          updated_at?: string
          updated_phone?: string | null
        }
        Update: {
          admin_email?: string | null
          admin_notes?: string | null
          approved_at?: string | null
          bank_account?: string | null
          bank_name?: string | null
          created_at?: string
          current_contract_id?: string | null
          emergency_contact?: string | null
          employee_email?: string
          employee_name?: string
          grace_period_until?: string | null
          hr_responded_at?: string | null
          hr_responded_by?: string | null
          hr_response?: string | null
          id?: string
          negotiation_notes?: string | null
          new_contract_id?: string | null
          nssf_number?: string | null
          pdf_url?: string | null
          policy_acknowledged?: boolean
          reason?: string
          rejected_at?: string | null
          requested_months?: number
          requested_other_terms?: string | null
          requested_position?: string | null
          requested_role_changes?: string | null
          requested_salary?: number | null
          signature?: string
          status?: string
          tin_number?: string | null
          updated_at?: string
          updated_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_renewal_requests_current_contract_id_fkey"
            columns: ["current_contract_id"]
            isOneToOne: false
            referencedRelation: "employee_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_renewal_requests_new_contract_id_fkey"
            columns: ["new_contract_id"]
            isOneToOne: false
            referencedRelation: "employee_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string | null
          id: string
          joined_at: string
          last_read_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string | null
        }
        Update: {
          conversation_id?: string | null
          id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversation_list_view"
            referencedColumns: ["conversation_id"]
          },
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          avatar_url: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          country: string
          created_at: string
          email: string
          id: string
          name: string
          phone: string | null
          status: string
          total_orders: number | null
          total_value: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          email: string
          id?: string
          name: string
          phone?: string | null
          status?: string
          total_orders?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Update: {
          country?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string | null
          status?: string
          total_orders?: number | null
          total_value?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      daily_finance_report_runs: {
        Row: {
          created_at: string
          cutoff_at: string
          email_result: Json | null
          id: string
          is_test: boolean
          report_date: string
          snapshot: NonNullable<Json>
          status: string
          storage_path: string | null
          updated_at: string
          verification_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cutoff_at: string
          email_result?: Json | null
          id?: string
          is_test?: boolean
          report_date: string
          snapshot: NonNullable<Json>
          status?: string
          storage_path?: string | null
          updated_at?: string
          verification_code: string
        }
        Update: {
          created_at?: string
          cutoff_at?: string
          email_result?: Json | null
          id?: string
          is_test?: boolean
          report_date?: string
          snapshot?: NonNullable<Json>
          status?: string
          storage_path?: string | null
          updated_at?: string
          verification_code?: string
        }
        Relationships: []
      }
      daily_reports: {
        Row: {
          actions_needed: string | null
          challenges: string | null
          created_at: string | null
          district: string
          farmers_visited: string[] | null
          id: string
          report_date: string | null
          submitted_at: string | null
          submitted_by: string
          total_kgs_mobilized: number
          villages_visited: string
        }
        ComputedFields: never
        Insert: {
          actions_needed?: string | null
          challenges?: string | null
          created_at?: string | null
          district: string
          farmers_visited?: string[] | null
          id?: string
          report_date?: string | null
          submitted_at?: string | null
          submitted_by: string
          total_kgs_mobilized?: number
          villages_visited: string
        }
        Update: {
          actions_needed?: string | null
          challenges?: string | null
          created_at?: string | null
          district?: string
          farmers_visited?: string[] | null
          id?: string
          report_date?: string | null
          submitted_at?: string | null
          submitted_by?: string
          total_kgs_mobilized?: number
          villages_visited?: string
        }
        Relationships: []
      }
      daily_tasks: {
        Row: {
          amount: number | null
          batch_number: string | null
          completed_at: string
          completed_by: string
          created_at: string
          date: string
          department: string
          description: string
          id: string
          task_type: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          batch_number?: string | null
          completed_at?: string
          completed_by: string
          created_at?: string
          date?: string
          department?: string
          description: string
          id?: string
          task_type: string
        }
        Update: {
          amount?: number | null
          batch_number?: string | null
          completed_at?: string
          completed_by?: string
          created_at?: string
          date?: string
          department?: string
          description?: string
          id?: string
          task_type?: string
        }
        Relationships: []
      }
      defect_library: {
        Row: {
          added_by: string
          category: string
          created_at: string | null
          defect_name: string
          description: string | null
          id: string
          image_url: string | null
          severity: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          added_by: string
          category: string
          created_at?: string | null
          defect_name: string
          description?: string | null
          id?: string
          image_url?: string | null
          severity?: string
          updated_at?: string | null
        }
        Update: {
          added_by?: string
          category?: string
          created_at?: string | null
          defect_name?: string
          description?: string | null
          id?: string
          image_url?: string | null
          severity?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      deletion_requests: {
        Row: {
          admin_comments: string | null
          created_at: string | null
          id: string
          reason: string
          record_data: NonNullable<Json>
          record_id: string
          requested_at: string | null
          requested_by: string
          requested_by_department: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string | null
          table_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_comments?: string | null
          created_at?: string | null
          id?: string
          reason: string
          record_data: NonNullable<Json>
          record_id: string
          requested_at?: string | null
          requested_by: string
          requested_by_department: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          table_name: string
          updated_at?: string | null
        }
        Update: {
          admin_comments?: string | null
          created_at?: string | null
          id?: string
          reason?: string
          record_data?: NonNullable<Json>
          record_id?: string
          requested_at?: string | null
          requested_by?: string
          requested_by_department?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string | null
          table_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      delivery_routes: {
        Row: {
          active_vehicles: number | null
          created_at: string | null
          distance_km: number
          estimated_hours: number | null
          frequency: string
          id: string
          locations: string[]
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active_vehicles?: number | null
          created_at?: string | null
          distance_km: number
          estimated_hours?: number | null
          frequency: string
          id?: string
          locations: string[]
          name: string
          updated_at?: string | null
        }
        Update: {
          active_vehicles?: number | null
          created_at?: string | null
          distance_km?: number
          estimated_hours?: number | null
          frequency?: string
          id?: string
          locations?: string[]
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      device_sessions: {
        Row: {
          auth_user_id: string | null
          browser: string | null
          created_at: string | null
          device_fingerprint: string
          device_name: string | null
          first_seen_at: string | null
          hardware_signature: string | null
          id: string
          is_trusted: boolean | null
          last_seen_at: string | null
          latitude: number | null
          location_label: string | null
          longitude: number | null
          os: string | null
          os_version: string | null
          rejected_at: string | null
          token_expires_at: string | null
          token_used_at: string | null
          user_agent: string | null
          user_email: string
          verification_token: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          browser?: string | null
          created_at?: string | null
          device_fingerprint: string
          device_name?: string | null
          first_seen_at?: string | null
          hardware_signature?: string | null
          id?: string
          is_trusted?: boolean | null
          last_seen_at?: string | null
          latitude?: number | null
          location_label?: string | null
          longitude?: number | null
          os?: string | null
          os_version?: string | null
          rejected_at?: string | null
          token_expires_at?: string | null
          token_used_at?: string | null
          user_agent?: string | null
          user_email: string
          verification_token?: string | null
        }
        Update: {
          auth_user_id?: string | null
          browser?: string | null
          created_at?: string | null
          device_fingerprint?: string
          device_name?: string | null
          first_seen_at?: string | null
          hardware_signature?: string | null
          id?: string
          is_trusted?: boolean | null
          last_seen_at?: string | null
          latitude?: number | null
          location_label?: string | null
          longitude?: number | null
          os?: string | null
          os_version?: string | null
          rejected_at?: string | null
          token_expires_at?: string | null
          token_used_at?: string | null
          user_agent?: string | null
          user_email?: string
          verification_token?: string | null
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          app: string | null
          created_at: string
          id: string
          platform: string
          ring_channel: string | null
          token: string
          updated_at: string
          user_id: string
          voip_token: string | null
        }
        ComputedFields: never
        Insert: {
          app?: string | null
          created_at?: string
          id?: string
          platform: string
          ring_channel?: string | null
          token: string
          updated_at?: string
          user_id: string
          voip_token?: string | null
        }
        Update: {
          app?: string | null
          created_at?: string
          id?: string
          platform?: string
          ring_channel?: string | null
          token?: string
          updated_at?: string
          user_id?: string
          voip_token?: string | null
        }
        Relationships: []
      }
      dispatch_monitoring_forms: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_uploaded_at: string | null
          bags_loaded: number | null
          batch_references: string | null
          buyer_weight: number | null
          client_op_id: string | null
          coffee_type: string | null
          container_number: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          destination_buyer: string | null
          dispatch_date: string | null
          dispatch_time: string | null
          dispatched_by: string | null
          driver_id_number: string | null
          driver_name: string | null
          driver_phone: string | null
          form_number: string
          gross_weight: number | null
          id: string
          inputted_by: string | null
          manager_name: string | null
          net_weight: number | null
          quality_analysis_attached: boolean
          receipt_attached: boolean
          remarks: string | null
          seal_numbers: string | null
          status: string
          tare_weight: number | null
          total_weight_store: number | null
          traceability_confirmed: boolean
          transporter: string | null
          truck_serial_number: string | null
          trucks: NonNullable<Json>
          updated_at: string
          vehicle_registrations: string | null
          warehouse: string | null
          weight_difference: number | null
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_uploaded_at?: string | null
          bags_loaded?: number | null
          batch_references?: string | null
          buyer_weight?: number | null
          client_op_id?: string | null
          coffee_type?: string | null
          container_number?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          destination_buyer?: string | null
          dispatch_date?: string | null
          dispatch_time?: string | null
          dispatched_by?: string | null
          driver_id_number?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          form_number: string
          gross_weight?: number | null
          id?: string
          inputted_by?: string | null
          manager_name?: string | null
          net_weight?: number | null
          quality_analysis_attached?: boolean
          receipt_attached?: boolean
          remarks?: string | null
          seal_numbers?: string | null
          status?: string
          tare_weight?: number | null
          total_weight_store?: number | null
          traceability_confirmed?: boolean
          transporter?: string | null
          truck_serial_number?: string | null
          trucks?: NonNullable<Json>
          updated_at?: string
          vehicle_registrations?: string | null
          warehouse?: string | null
          weight_difference?: number | null
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_uploaded_at?: string | null
          bags_loaded?: number | null
          batch_references?: string | null
          buyer_weight?: number | null
          client_op_id?: string | null
          coffee_type?: string | null
          container_number?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          destination_buyer?: string | null
          dispatch_date?: string | null
          dispatch_time?: string | null
          dispatched_by?: string | null
          driver_id_number?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          form_number?: string
          gross_weight?: number | null
          id?: string
          inputted_by?: string | null
          manager_name?: string | null
          net_weight?: number | null
          quality_analysis_attached?: boolean
          receipt_attached?: boolean
          remarks?: string | null
          seal_numbers?: string | null
          status?: string
          tare_weight?: number | null
          total_weight_store?: number | null
          traceability_confirmed?: boolean
          transporter?: string | null
          truck_serial_number?: string | null
          trucks?: NonNullable<Json>
          updated_at?: string
          vehicle_registrations?: string | null
          warehouse?: string | null
          weight_difference?: number | null
        }
        Relationships: []
      }
      display_tv_settings: {
        Row: {
          custom_slides: NonNullable<Json>
          hidden_slides: string[]
          id: number
          speed: number
          ticker_items: string[]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          custom_slides?: NonNullable<Json>
          hidden_slides?: string[]
          id?: number
          speed?: number
          ticker_items?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          custom_slides?: NonNullable<Json>
          hidden_slides?: string[]
          id?: number
          speed?: number
          ticker_items?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      edit_requests: {
        Row: {
          created_at: string
          id: string
          original_data: NonNullable<Json>
          proposed_changes: NonNullable<Json>
          reason: string
          record_id: string
          requested_by: string
          requested_by_department: string
          status: string
          table_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          original_data: NonNullable<Json>
          proposed_changes: NonNullable<Json>
          reason: string
          record_id: string
          requested_by: string
          requested_by_department?: string
          status?: string
          table_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          original_data?: NonNullable<Json>
          proposed_changes?: NonNullable<Json>
          reason?: string
          record_id?: string
          requested_by?: string
          requested_by_department?: string
          status?: string
          table_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_verification_codes: {
        Row: {
          attempts: number | null
          code: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          code: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number | null
          code?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      employee_contracts: {
        Row: {
          contract_duration_months: number | null
          contract_end_date: string | null
          contract_start_date: string
          contract_type: string
          created_at: string | null
          created_by: string | null
          department: string
          document_url: string | null
          employee_email: string
          employee_gac_id: string | null
          employee_id: string
          employee_name: string
          id: string
          notes: string | null
          position: string
          renewal_count: number | null
          renewed_from_id: string | null
          salary: number | null
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          contract_duration_months?: number | null
          contract_end_date?: string | null
          contract_start_date: string
          contract_type?: string
          created_at?: string | null
          created_by?: string | null
          department: string
          document_url?: string | null
          employee_email: string
          employee_gac_id?: string | null
          employee_id: string
          employee_name: string
          id?: string
          notes?: string | null
          position: string
          renewal_count?: number | null
          renewed_from_id?: string | null
          salary?: number | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          contract_duration_months?: number | null
          contract_end_date?: string | null
          contract_start_date?: string
          contract_type?: string
          created_at?: string | null
          created_by?: string | null
          department?: string
          document_url?: string | null
          employee_email?: string
          employee_gac_id?: string | null
          employee_id?: string
          employee_name?: string
          id?: string
          notes?: string | null
          position?: string
          renewal_count?: number | null
          renewed_from_id?: string | null
          salary?: number | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_contracts_renewed_from_id_fkey"
            columns: ["renewed_from_id"]
            isOneToOne: false
            referencedRelation: "employee_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_daily_reports: {
        Row: {
          created_at: string
          department: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          report_data: NonNullable<Json>
          report_date: string
          report_number: number | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          report_data?: NonNullable<Json>
          report_date?: string
          report_number?: number | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          report_data?: NonNullable<Json>
          report_date?: string
          report_number?: number | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      employee_login_tracker: {
        Row: {
          auth_user_id: string
          created_at: string
          employee_email: string | null
          employee_id: string | null
          employee_name: string | null
          id: string
          login_date: string
          login_time: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          created_at?: string
          employee_email?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          login_date?: string
          login_time?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          employee_email?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          login_date?: string
          login_time?: string
        }
        Relationships: []
      }
      employee_of_the_month: {
        Row: {
          bonus_amount: number | null
          bonus_awarded: boolean | null
          created_at: string
          created_by: string | null
          department: string | null
          email_scheduled_at: string | null
          email_sent: boolean | null
          employee_avatar_url: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          is_active: boolean | null
          month: number
          position: string | null
          rank: number
          reason: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          bonus_amount?: number | null
          bonus_awarded?: boolean | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          email_scheduled_at?: string | null
          email_sent?: boolean | null
          employee_avatar_url?: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          is_active?: boolean | null
          month: number
          position?: string | null
          rank?: number
          reason?: string | null
          year: number
        }
        Update: {
          bonus_amount?: number | null
          bonus_awarded?: boolean | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          email_scheduled_at?: string | null
          email_sent?: boolean | null
          employee_avatar_url?: string | null
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          is_active?: boolean | null
          month?: number
          position?: string | null
          rank?: number
          reason?: string | null
          year?: number
        }
        Relationships: []
      }
      employee_role_locks: {
        Row: {
          created_at: string
          department: string | null
          email: string
          locked_by: string | null
          permissions: string[]
          position: string | null
          reason: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          email: string
          locked_by?: string | null
          permissions?: string[]
          position?: string | null
          reason?: string | null
          role: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string
          locked_by?: string | null
          permissions?: string[]
          position?: string | null
          reason?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_salary_advances: {
        Row: {
          created_at: string
          created_by: string | null
          employee_email: string
          employee_name: string
          id: string
          minimum_payment: number
          original_amount: number
          reason: string | null
          remaining_balance: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_email: string
          employee_name: string
          id?: string
          minimum_payment?: number
          original_amount: number
          reason?: string | null
          remaining_balance: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_email?: string
          employee_name?: string
          id?: string
          minimum_payment?: number
          original_amount?: number
          reason?: string | null
          remaining_balance?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_salary_payments: {
        Row: {
          advance_deduction: number
          advance_id: string | null
          approved_at: string | null
          approved_by: string | null
          base_salary: number | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          disbursement_reference: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone: string | null
          finance_ledger_id: string | null
          finance_released_at: string | null
          finance_released_by: string | null
          gross_salary: number
          id: string
          net_salary: number
          notes: string | null
          nssf_employee: number
          nssf_employer: number
          nssf_total: number
          paye: number
          payment_label: string | null
          payment_method: string
          payment_month: string
          payroll_run_id: string | null
          processed_by: string
          processed_by_email: string
          salary_adjustment_amount: number
          salary_adjustment_id: string | null
          salary_adjustment_percentage: number | null
          salary_amount: number
          sms_sent: boolean | null
          status: string
          taxable_income: number
          time_deduction: number
          time_deduction_hours: number
          transaction_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advance_deduction?: number
          advance_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          base_salary?: number | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          disbursement_reference?: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone?: string | null
          finance_ledger_id?: string | null
          finance_released_at?: string | null
          finance_released_by?: string | null
          gross_salary?: number
          id?: string
          net_salary?: number
          notes?: string | null
          nssf_employee?: number
          nssf_employer?: number
          nssf_total?: number
          paye?: number
          payment_label?: string | null
          payment_method?: string
          payment_month: string
          payroll_run_id?: string | null
          processed_by: string
          processed_by_email: string
          salary_adjustment_amount?: number
          salary_adjustment_id?: string | null
          salary_adjustment_percentage?: number | null
          salary_amount?: number
          sms_sent?: boolean | null
          status?: string
          taxable_income?: number
          time_deduction?: number
          time_deduction_hours?: number
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          advance_deduction?: number
          advance_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          base_salary?: number | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          disbursement_reference?: string | null
          employee_email?: string
          employee_id?: string
          employee_name?: string
          employee_phone?: string | null
          finance_ledger_id?: string | null
          finance_released_at?: string | null
          finance_released_by?: string | null
          gross_salary?: number
          id?: string
          net_salary?: number
          notes?: string | null
          nssf_employee?: number
          nssf_employer?: number
          nssf_total?: number
          paye?: number
          payment_label?: string | null
          payment_method?: string
          payment_month?: string
          payroll_run_id?: string | null
          processed_by?: string
          processed_by_email?: string
          salary_adjustment_amount?: number
          salary_adjustment_id?: string | null
          salary_adjustment_percentage?: number | null
          salary_amount?: number
          sms_sent?: boolean | null
          status?: string
          taxable_income?: number
          time_deduction?: number
          time_deduction_hours?: number
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_salary_payments_salary_adjustment_id_fkey"
            columns: ["salary_adjustment_id"]
            isOneToOne: false
            referencedRelation: "salary_adjustments"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_suspensions: {
        Row: {
          created_at: string
          details: string | null
          employee_email: string
          employee_id: string | null
          employee_name: string
          employee_phone: string | null
          end_date: string
          id: string
          issued_by: string | null
          letter_body: string | null
          lift_notes: string | null
          lifted_at: string | null
          lifted_by: string | null
          pay_status: string
          reason: string
          report_back_date: string | null
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          employee_email: string
          employee_id?: string | null
          employee_name: string
          employee_phone?: string | null
          end_date: string
          id?: string
          issued_by?: string | null
          letter_body?: string | null
          lift_notes?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          pay_status?: string
          reason: string
          report_back_date?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          details?: string | null
          employee_email?: string
          employee_id?: string | null
          employee_name?: string
          employee_phone?: string | null
          end_date?: string
          id?: string
          issued_by?: string | null
          letter_body?: string | null
          lift_notes?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          pay_status?: string
          reason?: string
          report_back_date?: string | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      employee_tax_profile: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          non_resident: boolean
          nssf_exempt: boolean
          nssf_number: string | null
          paye_exempt: boolean
          tin: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          non_resident?: boolean
          nssf_exempt?: boolean
          nssf_number?: string | null
          paye_exempt?: boolean
          tin?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          non_resident?: boolean
          nssf_exempt?: boolean
          nssf_number?: string | null
          paye_exempt?: boolean
          tin?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          account_name: string | null
          account_number: string | null
          address: string | null
          alt_email: string | null
          alt_phone: string | null
          alternative_bank: string | null
          auth_user_id: string | null
          avatar_url: string | null
          bank_email: string | null
          bank_name: string | null
          bank_phone: string | null
          bypass_sms_verification: boolean | null
          created_at: string
          date_of_birth: string | null
          department: string
          disabled: boolean | null
          disabled_at: string | null
          disabled_reason: string | null
          district: string | null
          email: string
          emergency_contact: string | null
          employee_id: string | null
          exclude_from_salary_increment: boolean
          gender: string | null
          id: string
          is_training_account: boolean | null
          join_date: string
          last_notified_role: string | null
          marital_status: string | null
          name: string
          national_id_name: string | null
          national_id_number: string | null
          next_of_kin_name: string | null
          next_of_kin_phone: string | null
          next_of_kin_relationship: string | null
          nssf_number: string | null
          permissions: string[]
          phone: string | null
          position: string
          profile_completed: boolean | null
          role: string
          role_notification_shown_at: string | null
          salary: number
          salary_increment_excluded_at: string | null
          salary_increment_excluded_reason: string | null
          status: string
          tin_number: string | null
          training_progress: number | null
          tribe: string | null
          updated_at: string
          wallet_account_number: string
          wallet_frozen: boolean | null
          wallet_frozen_at: string | null
          wallet_frozen_by: string | null
          wallet_frozen_reason: string | null
          wallet_locked_amount: number
          wallet_locked_at: string | null
          wallet_locked_percentage: number | null
          wallet_locked_reason: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          address?: string | null
          alt_email?: string | null
          alt_phone?: string | null
          alternative_bank?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          bank_email?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          bypass_sms_verification?: boolean | null
          created_at?: string
          date_of_birth?: string | null
          department: string
          disabled?: boolean | null
          disabled_at?: string | null
          disabled_reason?: string | null
          district?: string | null
          email: string
          emergency_contact?: string | null
          employee_id?: string | null
          exclude_from_salary_increment?: boolean
          gender?: string | null
          id?: string
          is_training_account?: boolean | null
          join_date?: string
          last_notified_role?: string | null
          marital_status?: string | null
          name: string
          national_id_name?: string | null
          national_id_number?: string | null
          next_of_kin_name?: string | null
          next_of_kin_phone?: string | null
          next_of_kin_relationship?: string | null
          nssf_number?: string | null
          permissions?: string[]
          phone?: string | null
          position: string
          profile_completed?: boolean | null
          role?: string
          role_notification_shown_at?: string | null
          salary?: number
          salary_increment_excluded_at?: string | null
          salary_increment_excluded_reason?: string | null
          status?: string
          tin_number?: string | null
          training_progress?: number | null
          tribe?: string | null
          updated_at?: string
          wallet_account_number?: string
          wallet_frozen?: boolean | null
          wallet_frozen_at?: string | null
          wallet_frozen_by?: string | null
          wallet_frozen_reason?: string | null
          wallet_locked_amount?: number
          wallet_locked_at?: string | null
          wallet_locked_percentage?: number | null
          wallet_locked_reason?: string | null
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          address?: string | null
          alt_email?: string | null
          alt_phone?: string | null
          alternative_bank?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          bank_email?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          bypass_sms_verification?: boolean | null
          created_at?: string
          date_of_birth?: string | null
          department?: string
          disabled?: boolean | null
          disabled_at?: string | null
          disabled_reason?: string | null
          district?: string | null
          email?: string
          emergency_contact?: string | null
          employee_id?: string | null
          exclude_from_salary_increment?: boolean
          gender?: string | null
          id?: string
          is_training_account?: boolean | null
          join_date?: string
          last_notified_role?: string | null
          marital_status?: string | null
          name?: string
          national_id_name?: string | null
          national_id_number?: string | null
          next_of_kin_name?: string | null
          next_of_kin_phone?: string | null
          next_of_kin_relationship?: string | null
          nssf_number?: string | null
          permissions?: string[]
          phone?: string | null
          position?: string
          profile_completed?: boolean | null
          role?: string
          role_notification_shown_at?: string | null
          salary?: number
          salary_increment_excluded_at?: string | null
          salary_increment_excluded_reason?: string | null
          status?: string
          tin_number?: string | null
          training_progress?: number | null
          tribe?: string | null
          updated_at?: string
          wallet_account_number?: string
          wallet_frozen?: boolean | null
          wallet_frozen_at?: string | null
          wallet_frozen_by?: string | null
          wallet_frozen_reason?: string | null
          wallet_locked_amount?: number
          wallet_locked_at?: string | null
          wallet_locked_percentage?: number | null
          wallet_locked_reason?: string | null
        }
        Relationships: []
      }
      erp_admin_account_events: {
        Row: {
          action: string
          actor_email: string
          actor_user_id: string
          created_at: string
          employee_id: string
          id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email: string
          actor_user_id: string
          created_at?: string
          employee_id: string
          id?: string
          reason: string
        }
        Update: {
          action?: string
          actor_email?: string
          actor_user_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_admin_account_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_admin_account_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_admin_account_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      erp_finance_events: {
        Row: {
          action: string
          actor_id: string
          actor_name: string
          created_at: string
          id: string
          note: string | null
          record_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          actor_name: string
          created_at?: string
          id?: string
          note?: string | null
          record_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_name?: string
          created_at?: string
          id?: string
          note?: string | null
          record_id?: string
        }
        Relationships: []
      }
      erp_supplier_payment_requests: {
        Row: {
          amount: number
          approved_by: string | null
          approved_by_name: string | null
          created_at: string
          decision_note: string | null
          id: string
          lot_id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          payment_date: string | null
          posted_by: string | null
          posted_by_name: string | null
          posted_payment_id: string | null
          reference: string | null
          requested_by: string
          requested_by_name: string
          status: string
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_by?: string | null
          approved_by_name?: string | null
          created_at?: string
          decision_note?: string | null
          id: string
          lot_id: string
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          payment_date?: string | null
          posted_by?: string | null
          posted_by_name?: string | null
          posted_payment_id?: string | null
          reference?: string | null
          requested_by: string
          requested_by_name: string
          status?: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_by?: string | null
          approved_by_name?: string | null
          created_at?: string
          decision_note?: string | null
          id?: string
          lot_id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          payment_date?: string | null
          posted_by?: string | null
          posted_by_name?: string | null
          posted_payment_id?: string | null
          reference?: string | null
          requested_by?: string
          requested_by_name?: string
          status?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_supplier_payment_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_posted_payment_id_fkey"
            columns: ["posted_payment_id"]
            isOneToOne: true
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_posted_payment_id_fkey"
            columns: ["posted_payment_id"]
            isOneToOne: true
            referencedRelation: "supplier_payments_report"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "erp_supplier_payment_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      eudr_batch_sales: {
        Row: {
          attached_by: string
          batch_id: string
          created_at: string
          id: string
          kilograms_allocated: number
          notes: string | null
          sale_transaction_id: string
        }
        ComputedFields: never
        Insert: {
          attached_by: string
          batch_id: string
          created_at?: string
          id?: string
          kilograms_allocated?: number
          notes?: string | null
          sale_transaction_id: string
        }
        Update: {
          attached_by?: string
          batch_id?: string
          created_at?: string
          id?: string
          kilograms_allocated?: number
          notes?: string | null
          sale_transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "eudr_batch_sales_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "eudr_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eudr_batch_sales_sale_transaction_id_fkey"
            columns: ["sale_transaction_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      eudr_batches: {
        Row: {
          available_kilograms: number
          batch_identifier: string
          batch_sequence: number
          created_at: string | null
          document_id: string
          id: string
          kilograms: number
          receipts: string[]
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          available_kilograms?: number
          batch_identifier: string
          batch_sequence: number
          created_at?: string | null
          document_id: string
          id?: string
          kilograms?: number
          receipts?: string[]
          status?: string
          updated_at?: string | null
        }
        Update: {
          available_kilograms?: number
          batch_identifier?: string
          batch_sequence?: number
          created_at?: string | null
          document_id?: string
          id?: string
          kilograms?: number
          receipts?: string[]
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eudr_batches_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "eudr_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      eudr_dispatch_reports: {
        Row: {
          attachment_name: string | null
          attachment_url: string | null
          bags_deducted: number | null
          buyer_quality_remarks: string | null
          buyer_verification: NonNullable<Json>
          coffee_type: string
          created_at: string
          created_by: string
          created_by_name: string
          deduction_reasons: string[] | null
          destination_buyer: string
          dispatch_analysis_id: string | null
          dispatch_date: string
          dispatch_location: string
          dispatch_supervisor: string
          id: string
          quality_checked_by_buyer: boolean | null
          remarks: string | null
          status: string
          total_deducted_weight: number | null
          trucks: NonNullable<Json>
          updated_at: string
          vehicle_registrations: string | null
          weighbridge_tickets: Json | null
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_url?: string | null
          bags_deducted?: number | null
          buyer_quality_remarks?: string | null
          buyer_verification?: NonNullable<Json>
          coffee_type: string
          created_at?: string
          created_by: string
          created_by_name: string
          deduction_reasons?: string[] | null
          destination_buyer: string
          dispatch_analysis_id?: string | null
          dispatch_date: string
          dispatch_location: string
          dispatch_supervisor: string
          id?: string
          quality_checked_by_buyer?: boolean | null
          remarks?: string | null
          status?: string
          total_deducted_weight?: number | null
          trucks?: NonNullable<Json>
          updated_at?: string
          vehicle_registrations?: string | null
          weighbridge_tickets?: Json | null
        }
        Update: {
          attachment_name?: string | null
          attachment_url?: string | null
          bags_deducted?: number | null
          buyer_quality_remarks?: string | null
          buyer_verification?: NonNullable<Json>
          coffee_type?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          deduction_reasons?: string[] | null
          destination_buyer?: string
          dispatch_analysis_id?: string | null
          dispatch_date?: string
          dispatch_location?: string
          dispatch_supervisor?: string
          id?: string
          quality_checked_by_buyer?: boolean | null
          remarks?: string | null
          status?: string
          total_deducted_weight?: number | null
          trucks?: NonNullable<Json>
          updated_at?: string
          vehicle_registrations?: string | null
          weighbridge_tickets?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "eudr_dispatch_reports_dispatch_analysis_id_fkey"
            columns: ["dispatch_analysis_id"]
            isOneToOne: false
            referencedRelation: "quality_dispatch_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      eudr_documents: {
        Row: {
          available_kilograms: number
          batch_number: string
          coffee_type: string
          created_at: string | null
          date: string
          documentation_notes: string | null
          id: string
          status: string
          total_bulked_coffee: number | null
          total_kilograms: number
          total_receipts: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          available_kilograms: number
          batch_number: string
          coffee_type: string
          created_at?: string | null
          date: string
          documentation_notes?: string | null
          id?: string
          status?: string
          total_bulked_coffee?: number | null
          total_kilograms: number
          total_receipts?: number
          updated_at?: string | null
        }
        Update: {
          available_kilograms?: number
          batch_number?: string
          coffee_type?: string
          created_at?: string | null
          date?: string
          documentation_notes?: string | null
          id?: string
          status?: string
          total_bulked_coffee?: number | null
          total_kilograms?: number
          total_receipts?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      eudr_sales: {
        Row: {
          batch_id: string
          batch_identifier: string
          coffee_type: string
          created_at: string | null
          document_id: string
          id: string
          kilograms: number
          remaining_batch_kilograms: number
          sale_date: string
          sale_price: number
          sold_to: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          batch_identifier: string
          coffee_type: string
          created_at?: string | null
          document_id: string
          id?: string
          kilograms: number
          remaining_batch_kilograms: number
          sale_date: string
          sale_price: number
          sold_to: string
        }
        Update: {
          batch_id?: string
          batch_identifier?: string
          coffee_type?: string
          created_at?: string | null
          document_id?: string
          id?: string
          kilograms?: number
          remaining_batch_kilograms?: number
          sale_date?: string
          sale_price?: number
          sold_to?: string
        }
        Relationships: [
          {
            foreignKeyName: "eudr_sales_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "eudr_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eudr_sales_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "eudr_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      excel_loyalty_rows: {
        Row: {
          amount: number
          awarded: boolean
          awarded_employee_id: string | null
          awarded_name: string | null
          awarded_user_id: string | null
          created_at: string
          file_id: string
          file_name: string
          id: string
          matched_by: string | null
          row_key: string
          row_preview: string | null
          sheet_name: string
          skip_reason: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          awarded?: boolean
          awarded_employee_id?: string | null
          awarded_name?: string | null
          awarded_user_id?: string | null
          created_at?: string
          file_id: string
          file_name: string
          id?: string
          matched_by?: string | null
          row_key: string
          row_preview?: string | null
          sheet_name: string
          skip_reason?: string | null
        }
        Update: {
          amount?: number
          awarded?: boolean
          awarded_employee_id?: string | null
          awarded_name?: string | null
          awarded_user_id?: string | null
          created_at?: string
          file_id?: string
          file_name?: string
          id?: string
          matched_by?: string | null
          row_key?: string
          row_preview?: string | null
          sheet_name?: string
          skip_reason?: string | null
        }
        Relationships: []
      }
      excel_loyalty_scans: {
        Row: {
          amount_total: number
          details: NonNullable<Json>
          error: string | null
          files_scanned: number
          finished_at: string | null
          id: string
          rows_awarded: number
          rows_new: number
          rows_seen: number
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_total?: number
          details?: NonNullable<Json>
          error?: string | null
          files_scanned?: number
          finished_at?: string | null
          id?: string
          rows_awarded?: number
          rows_new?: number
          rows_seen?: number
          started_at?: string
          status?: string
        }
        Update: {
          amount_total?: number
          details?: NonNullable<Json>
          error?: string | null
          files_scanned?: number
          finished_at?: string | null
          id?: string
          rows_awarded?: number
          rows_new?: number
          rows_seen?: number
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          cost_centre: string | null
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          cost_centre?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          updated_at?: string | null
        }
        Update: {
          cost_centre?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      expense_template_refs: {
        Row: {
          approval_type: string
          created_at: string
          employee_email: string | null
          employee_name: string | null
          ref: string
          request_id: string | null
          template_type: string
          used: boolean
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          approval_type: string
          created_at?: string
          employee_email?: string | null
          employee_name?: string | null
          ref: string
          request_id?: string | null
          template_type: string
          used?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          approval_type?: string
          created_at?: string
          employee_email?: string | null
          employee_name?: string | null
          ref?: string
          request_id?: string | null
          template_type?: string
          used?: boolean
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      external_payout_requests: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          approved_email: string | null
          charge: number
          created_at: string
          description: string
          id: string
          kind: string
          national_id: string | null
          notes: string | null
          payment_method: string
          provider: string
          recipient_name: string
          recipient_phone: string
          requested_by: string
          requested_email: string
          requested_name: string
          result_record_id: string | null
          result_status: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          approved_email?: string | null
          charge?: number
          created_at?: string
          description: string
          id?: string
          kind: string
          national_id?: string | null
          notes?: string | null
          payment_method?: string
          provider?: string
          recipient_name: string
          recipient_phone: string
          requested_by: string
          requested_email: string
          requested_name: string
          result_record_id?: string | null
          result_status?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          approved_email?: string | null
          charge?: number
          created_at?: string
          description?: string
          id?: string
          kind?: string
          national_id?: string | null
          notes?: string | null
          payment_method?: string
          provider?: string
          recipient_name?: string
          recipient_phone?: string
          requested_by?: string
          requested_email?: string
          requested_name?: string
          result_record_id?: string | null
          result_status?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      face_credentials: {
        Row: {
          created_at: string
          descriptor: NonNullable<Json>
          device_label: string | null
          email: string
          id: string
          last_used_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descriptor: NonNullable<Json>
          device_label?: string | null
          email: string
          id?: string
          last_used_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          descriptor?: NonNullable<Json>
          device_label?: string | null
          email?: string
          id?: string
          last_used_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      facilitation_requests: {
        Row: {
          amount_requested: number
          approved_at: string | null
          approved_by: string | null
          created_at: string | null
          date_needed: string
          evidence_url: string | null
          id: string
          purpose: string
          rejection_reason: string | null
          request_type: string
          requested_by: string
          status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_requested: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string | null
          date_needed: string
          evidence_url?: string | null
          id?: string
          purpose: string
          rejection_reason?: string | null
          request_type: string
          requested_by: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          amount_requested?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string | null
          date_needed?: string
          evidence_url?: string | null
          id?: string
          purpose?: string
          rejection_reason?: string | null
          request_type?: string
          requested_by?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      farmer_profiles: {
        Row: {
          coffee_type: string
          created_at: string | null
          created_by: string
          full_name: string
          gps_latitude: number | null
          gps_longitude: number | null
          id: string
          id_photo_url: string | null
          notes: string | null
          outstanding_advance: number | null
          parish: string | null
          phone: string
          photo_url: string | null
          subcounty: string | null
          total_purchases_kg: number | null
          updated_at: string | null
          village: string
        }
        ComputedFields: never
        Insert: {
          coffee_type: string
          created_at?: string | null
          created_by: string
          full_name: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          id?: string
          id_photo_url?: string | null
          notes?: string | null
          outstanding_advance?: number | null
          parish?: string | null
          phone: string
          photo_url?: string | null
          subcounty?: string | null
          total_purchases_kg?: number | null
          updated_at?: string | null
          village: string
        }
        Update: {
          coffee_type?: string
          created_at?: string | null
          created_by?: string
          full_name?: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          id?: string
          id_photo_url?: string | null
          notes?: string | null
          outstanding_advance?: number | null
          parish?: string | null
          phone?: string
          photo_url?: string | null
          subcounty?: string | null
          total_purchases_kg?: number | null
          updated_at?: string | null
          village?: string
        }
        Relationships: []
      }
      field_agents: {
        Row: {
          collections_count: number | null
          created_at: string
          id: string
          last_report_date: string | null
          name: string
          phone: string | null
          region: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          collections_count?: number | null
          created_at?: string
          id?: string
          last_report_date?: string | null
          name: string
          phone?: string | null
          region: string
          status?: string
          updated_at?: string
        }
        Update: {
          collections_count?: number | null
          created_at?: string
          id?: string
          last_report_date?: string | null
          name?: string
          phone?: string | null
          region?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      field_assessment_prices: {
        Row: {
          assessment_id: string | null
          coffee_type: string
          common_price_ugx: number | null
          created_at: string | null
          highest_price_ugx: number | null
          id: string
          lowest_price_ugx: number | null
          notes: string | null
          who_is_buying: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_id?: string | null
          coffee_type: string
          common_price_ugx?: number | null
          created_at?: string | null
          highest_price_ugx?: number | null
          id?: string
          lowest_price_ugx?: number | null
          notes?: string | null
          who_is_buying?: string | null
        }
        Update: {
          assessment_id?: string | null
          coffee_type?: string
          common_price_ugx?: number | null
          created_at?: string | null
          highest_price_ugx?: number | null
          id?: string
          lowest_price_ugx?: number | null
          notes?: string | null
          who_is_buying?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_assessment_prices_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "field_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      field_assessment_suppliers: {
        Row: {
          assessment_id: string | null
          created_at: string | null
          estimated_kgs: number | null
          expected_selling_date: string | null
          id: string
          phone: string | null
          supplier_name: string
          village: string | null
        }
        ComputedFields: never
        Insert: {
          assessment_id?: string | null
          created_at?: string | null
          estimated_kgs?: number | null
          expected_selling_date?: string | null
          id?: string
          phone?: string | null
          supplier_name: string
          village?: string | null
        }
        Update: {
          assessment_id?: string | null
          created_at?: string | null
          estimated_kgs?: number | null
          expected_selling_date?: string | null
          id?: string
          phone?: string | null
          supplier_name?: string
          village?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_assessment_suppliers_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "field_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      field_assessment_traders: {
        Row: {
          assessment_id: string | null
          contact: string | null
          created_at: string | null
          id: string
          notes: string | null
          trader_name: string
        }
        ComputedFields: never
        Insert: {
          assessment_id?: string | null
          contact?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          trader_name: string
        }
        Update: {
          assessment_id?: string | null
          contact?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          trader_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_assessment_traders_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "field_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      field_assessments: {
        Row: {
          area_village: string
          coffee_on_trees_percent: number | null
          coffee_variety: string | null
          common_defects: string | null
          competitor_names: string | null
          competitor_price_advantage: string | null
          competitors_active: boolean | null
          contamination_risk: string | null
          created_at: string | null
          crop_condition: string | null
          district: string | null
          drying_method: string | null
          end_time: string | null
          estimated_harvest_potential_kg: number | null
          expected_peak_harvest: string | null
          farmer_action_advised: string | null
          farmer_group_association: string | null
          farmers_visited: number | null
          farmers_willing_reason: string | null
          farmers_willing_to_sell: string | null
          gps_landmark: string | null
          gps_latitude: number | null
          gps_longitude: number | null
          green_bean_available_kg: number | null
          harvest_handling_method: string | null
          harvest_ongoing: boolean | null
          id: string
          key_risks: string | null
          market_behavior_notes: string | null
          new_suppliers_identified: number | null
          next_followup_date: string | null
          opportunities: string | null
          pest_disease_level: string | null
          pest_disease_names: string | null
          photo_references: string | null
          photos_taken: boolean | null
          prepared_by: string
          prepared_by_signature: string | null
          price_manipulation: boolean | null
          price_movement: string | null
          price_movement_reason: string | null
          quality_recommendations: string | null
          recommended_action: string | null
          recommended_buying_price_ugx: number | null
          reviewed_by_supervisor: string | null
          sample_reference_code: string | null
          sample_type_weight: string | null
          samples_collected: boolean | null
          soil_condition: string | null
          soil_testing_locations: string | null
          start_time: string | null
          status: string | null
          storage_method: string | null
          sub_county: string | null
          submitted_by: string | null
          supervisor_signature: string | null
          team_members: string
          traders_active: boolean | null
          updated_at: string | null
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          area_village: string
          coffee_on_trees_percent?: number | null
          coffee_variety?: string | null
          common_defects?: string | null
          competitor_names?: string | null
          competitor_price_advantage?: string | null
          competitors_active?: boolean | null
          contamination_risk?: string | null
          created_at?: string | null
          crop_condition?: string | null
          district?: string | null
          drying_method?: string | null
          end_time?: string | null
          estimated_harvest_potential_kg?: number | null
          expected_peak_harvest?: string | null
          farmer_action_advised?: string | null
          farmer_group_association?: string | null
          farmers_visited?: number | null
          farmers_willing_reason?: string | null
          farmers_willing_to_sell?: string | null
          gps_landmark?: string | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          green_bean_available_kg?: number | null
          harvest_handling_method?: string | null
          harvest_ongoing?: boolean | null
          id?: string
          key_risks?: string | null
          market_behavior_notes?: string | null
          new_suppliers_identified?: number | null
          next_followup_date?: string | null
          opportunities?: string | null
          pest_disease_level?: string | null
          pest_disease_names?: string | null
          photo_references?: string | null
          photos_taken?: boolean | null
          prepared_by: string
          prepared_by_signature?: string | null
          price_manipulation?: boolean | null
          price_movement?: string | null
          price_movement_reason?: string | null
          quality_recommendations?: string | null
          recommended_action?: string | null
          recommended_buying_price_ugx?: number | null
          reviewed_by_supervisor?: string | null
          sample_reference_code?: string | null
          sample_type_weight?: string | null
          samples_collected?: boolean | null
          soil_condition?: string | null
          soil_testing_locations?: string | null
          start_time?: string | null
          status?: string | null
          storage_method?: string | null
          sub_county?: string | null
          submitted_by?: string | null
          supervisor_signature?: string | null
          team_members: string
          traders_active?: boolean | null
          updated_at?: string | null
          visit_date?: string
        }
        Update: {
          area_village?: string
          coffee_on_trees_percent?: number | null
          coffee_variety?: string | null
          common_defects?: string | null
          competitor_names?: string | null
          competitor_price_advantage?: string | null
          competitors_active?: boolean | null
          contamination_risk?: string | null
          created_at?: string | null
          crop_condition?: string | null
          district?: string | null
          drying_method?: string | null
          end_time?: string | null
          estimated_harvest_potential_kg?: number | null
          expected_peak_harvest?: string | null
          farmer_action_advised?: string | null
          farmer_group_association?: string | null
          farmers_visited?: number | null
          farmers_willing_reason?: string | null
          farmers_willing_to_sell?: string | null
          gps_landmark?: string | null
          gps_latitude?: number | null
          gps_longitude?: number | null
          green_bean_available_kg?: number | null
          harvest_handling_method?: string | null
          harvest_ongoing?: boolean | null
          id?: string
          key_risks?: string | null
          market_behavior_notes?: string | null
          new_suppliers_identified?: number | null
          next_followup_date?: string | null
          opportunities?: string | null
          pest_disease_level?: string | null
          pest_disease_names?: string | null
          photo_references?: string | null
          photos_taken?: boolean | null
          prepared_by?: string
          prepared_by_signature?: string | null
          price_manipulation?: boolean | null
          price_movement?: string | null
          price_movement_reason?: string | null
          quality_recommendations?: string | null
          recommended_action?: string | null
          recommended_buying_price_ugx?: number | null
          reviewed_by_supervisor?: string | null
          sample_reference_code?: string | null
          sample_type_weight?: string | null
          samples_collected?: boolean | null
          soil_condition?: string | null
          soil_testing_locations?: string | null
          start_time?: string | null
          status?: string | null
          storage_method?: string | null
          sub_county?: string | null
          submitted_by?: string | null
          supervisor_signature?: string | null
          team_members?: string
          traders_active?: boolean | null
          updated_at?: string | null
          visit_date?: string
        }
        Relationships: []
      }
      field_attendance_logs: {
        Row: {
          check_in_gps_latitude: number | null
          check_in_gps_longitude: number | null
          check_in_time: string | null
          check_out_gps_latitude: number | null
          check_out_gps_longitude: number | null
          check_out_time: string | null
          created_at: string | null
          date: string | null
          duration_minutes: number | null
          field_agent: string
          id: string
          location_name: string | null
        }
        ComputedFields: never
        Insert: {
          check_in_gps_latitude?: number | null
          check_in_gps_longitude?: number | null
          check_in_time?: string | null
          check_out_gps_latitude?: number | null
          check_out_gps_longitude?: number | null
          check_out_time?: string | null
          created_at?: string | null
          date?: string | null
          duration_minutes?: number | null
          field_agent: string
          id?: string
          location_name?: string | null
        }
        Update: {
          check_in_gps_latitude?: number | null
          check_in_gps_longitude?: number | null
          check_in_time?: string | null
          check_out_gps_latitude?: number | null
          check_out_gps_longitude?: number | null
          check_out_time?: string | null
          created_at?: string | null
          date?: string | null
          duration_minutes?: number | null
          field_agent?: string
          id?: string
          location_name?: string | null
        }
        Relationships: []
      }
      field_collections: {
        Row: {
          agent_id: string | null
          agent_name: string
          bags: number
          batch_number: string | null
          collection_date: string
          created_at: string
          farmer_name: string
          id: string
          location: string
          quality_grade: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          agent_name: string
          bags: number
          batch_number?: string | null
          collection_date?: string
          created_at?: string
          farmer_name: string
          id?: string
          location: string
          quality_grade: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          agent_name?: string
          bags?: number
          batch_number?: string | null
          collection_date?: string
          created_at?: string
          farmer_name?: string
          id?: string
          location?: string
          quality_grade?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_collections_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "field_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      field_purchases: {
        Row: {
          advance_deducted: number | null
          category: string
          coffee_type: string
          created_at: string | null
          created_by: string
          delivery_slip_generated: boolean | null
          farmer_id: string | null
          farmer_name: string
          gps_latitude: number | null
          gps_longitude: number | null
          id: string
          image_url: string | null
          kgs_purchased: number
          moisture_percentage: number | null
          purchase_date: string | null
          quality_notes: string | null
          status: string | null
          total_value: number
          unit_price: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          advance_deducted?: number | null
          category: string
          coffee_type: string
          created_at?: string | null
          created_by: string
          delivery_slip_generated?: boolean | null
          farmer_id?: string | null
          farmer_name: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          id?: string
          image_url?: string | null
          kgs_purchased: number
          moisture_percentage?: number | null
          purchase_date?: string | null
          quality_notes?: string | null
          status?: string | null
          total_value: number
          unit_price: number
          updated_at?: string | null
        }
        Update: {
          advance_deducted?: number | null
          category?: string
          coffee_type?: string
          created_at?: string | null
          created_by?: string
          delivery_slip_generated?: boolean | null
          farmer_id?: string | null
          farmer_name?: string
          gps_latitude?: number | null
          gps_longitude?: number | null
          id?: string
          image_url?: string | null
          kgs_purchased?: number
          moisture_percentage?: number | null
          purchase_date?: string | null
          quality_notes?: string | null
          status?: string | null
          total_value?: number
          unit_price?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "field_purchases_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_advances: {
        Row: {
          amount: number
          cleared_at: string | null
          created_at: string | null
          id: string
          notes: string | null
          reference: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          cleared_at?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          reference?: string | null
          status?: string | null
        }
        Update: {
          amount?: number
          cleared_at?: string | null
          created_at?: string | null
          id?: string
          notes?: string | null
          reference?: string | null
          status?: string | null
        }
        Relationships: []
      }
      finance_cash_balance: {
        Row: {
          created_at: string
          current_balance: number
          id: string
          last_updated: string
          singleton: boolean
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_balance?: number
          id?: string
          last_updated?: string
          singleton?: boolean
          updated_by: string
        }
        Update: {
          created_at?: string
          current_balance?: number
          id?: string
          last_updated?: string
          singleton?: boolean
          updated_by?: string
        }
        Relationships: []
      }
      finance_cash_transactions: {
        Row: {
          amount: number
          approval_role: string | null
          balance_after: number
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string
          id: string
          notes: string | null
          reference: string | null
          status: string
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approval_role?: string | null
          balance_after?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by: string
          id?: string
          notes?: string | null
          reference?: string | null
          status?: string
          transaction_type: string
        }
        Update: {
          amount?: number
          approval_role?: string | null
          balance_after?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          id?: string
          notes?: string | null
          reference?: string | null
          status?: string
          transaction_type?: string
        }
        Relationships: []
      }
      finance_coffee_lots: {
        Row: {
          advance_recovered_ugx: number
          amount_paid_ugx: number
          assessed_at: string
          assessed_by: string
          balance_ugx: number | null
          batch_number: string | null
          coffee_record_id: string | null
          created_at: string
          finance_notes: string | null
          finance_status: Database["public"]["Enums"]["lot_finance_status"]
          grn_file_name: string | null
          grn_file_url: string | null
          grn_number: string | null
          id: string
          payment_status: string
          quality_assessment_id: string | null
          quality_json: NonNullable<Json>
          quantity_kg: number
          supplier_id: string | null
          total_amount_ugx: number | null
          unit_price_ugx: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advance_recovered_ugx?: number
          amount_paid_ugx?: number
          assessed_at?: string
          assessed_by: string
          balance_ugx?: never
          batch_number?: string | null
          coffee_record_id?: string | null
          created_at?: string
          finance_notes?: string | null
          finance_status?: Database["public"]["Enums"]["lot_finance_status"]
          grn_file_name?: string | null
          grn_file_url?: string | null
          grn_number?: string | null
          id?: string
          payment_status?: string
          quality_assessment_id?: string | null
          quality_json: NonNullable<Json>
          quantity_kg: number
          supplier_id?: string | null
          total_amount_ugx?: never
          unit_price_ugx: number
          updated_at?: string
        }
        Update: {
          advance_recovered_ugx?: number
          amount_paid_ugx?: number
          assessed_at?: string
          assessed_by?: string
          balance_ugx?: never
          batch_number?: string | null
          coffee_record_id?: string | null
          created_at?: string
          finance_notes?: string | null
          finance_status?: Database["public"]["Enums"]["lot_finance_status"]
          grn_file_name?: string | null
          grn_file_url?: string | null
          grn_number?: string | null
          id?: string
          payment_status?: string
          quality_assessment_id?: string | null
          quality_json?: NonNullable<Json>
          quantity_kg?: number
          supplier_id?: string | null
          total_amount_ugx?: never
          unit_price_ugx?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_coffee_lots_coffee_record_id_fkey"
            columns: ["coffee_record_id"]
            isOneToOne: false
            referencedRelation: "coffee_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_coffee_lots_quality_assessment_id_fkey"
            columns: ["quality_assessment_id"]
            isOneToOne: true
            referencedRelation: "quality_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_coffee_lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_coffee_lots_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_expenses: {
        Row: {
          amount: number
          approval_request_id: string | null
          category: string
          created_at: string
          date: string
          department: string | null
          description: string
          id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approval_request_id?: string | null
          category: string
          created_at?: string
          date: string
          department?: string | null
          description: string
          id?: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approval_request_id?: string | null
          category?: string
          created_at?: string
          date?: string
          department?: string | null
          description?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_expenses_approval_request_id_fkey"
            columns: ["approval_request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_prices: {
        Row: {
          base_price: number | null
          coffee_type: string
          created_at: string | null
          created_by: string | null
          differential: number | null
          grade: string | null
          id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          base_price?: number | null
          coffee_type: string
          created_at?: string | null
          created_by?: string | null
          differential?: number | null
          grade?: string | null
          id?: string
          notes?: string | null
        }
        Update: {
          base_price?: number | null
          coffee_type?: string
          created_at?: string | null
          created_by?: string | null
          differential?: number | null
          grade?: string | null
          id?: string
          notes?: string | null
        }
        Relationships: []
      }
      finance_reconciliation_items: {
        Row: {
          advance_id: string | null
          amount_ugx: number
          cash_transaction_id: string | null
          created_at: string
          description: string | null
          id: string
          item_type: string
          kilograms: number
          lot_id: string | null
          payment_id: string | null
          reconciliation_id: string
          reference: string | null
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          advance_id?: string | null
          amount_ugx?: number
          cash_transaction_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          item_type: string
          kilograms?: number
          lot_id?: string | null
          payment_id?: string | null
          reconciliation_id: string
          reference?: string | null
          supplier_id?: string | null
        }
        Update: {
          advance_id?: string | null
          amount_ugx?: number
          cash_transaction_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          item_type?: string
          kilograms?: number
          lot_id?: string | null
          payment_id?: string | null
          reconciliation_id?: string
          reference?: string | null
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "finance_reconciliation_items_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "supplier_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_cash_transaction_id_fkey"
            columns: ["cash_transaction_id"]
            isOneToOne: false
            referencedRelation: "finance_cash_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments_report"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "finance_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_reconciliation_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_reconciliations: {
        Row: {
          actual_closing_cash_ugx: number
          advances_issued_ugx: number
          approved_at: string | null
          approved_by: string | null
          cash_topups_ugx: number
          created_at: string
          difference_ugx: number
          expected_closing_cash_ugx: number
          expenses_ugx: number
          id: string
          notes: string | null
          opening_cash_ugx: number
          period_type: string
          prepared_by: string
          reconciliation_date: string
          status: string
          supplier_payments_ugx: number
          total_advances_outstanding_ugx: number
          total_advances_recovered_ugx: number
          total_coffee_payable_ugx: number
          total_paid_to_suppliers_ugx: number
          total_supplier_balances_ugx: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_closing_cash_ugx?: number
          advances_issued_ugx?: number
          approved_at?: string | null
          approved_by?: string | null
          cash_topups_ugx?: number
          created_at?: string
          difference_ugx?: number
          expected_closing_cash_ugx?: number
          expenses_ugx?: number
          id?: string
          notes?: string | null
          opening_cash_ugx?: number
          period_type?: string
          prepared_by: string
          reconciliation_date?: string
          status?: string
          supplier_payments_ugx?: number
          total_advances_outstanding_ugx?: number
          total_advances_recovered_ugx?: number
          total_coffee_payable_ugx?: number
          total_paid_to_suppliers_ugx?: number
          total_supplier_balances_ugx?: number
          updated_at?: string
        }
        Update: {
          actual_closing_cash_ugx?: number
          advances_issued_ugx?: number
          approved_at?: string | null
          approved_by?: string | null
          cash_topups_ugx?: number
          created_at?: string
          difference_ugx?: number
          expected_closing_cash_ugx?: number
          expenses_ugx?: number
          id?: string
          notes?: string | null
          opening_cash_ugx?: number
          period_type?: string
          prepared_by?: string
          reconciliation_date?: string
          status?: string
          supplier_payments_ugx?: number
          total_advances_outstanding_ugx?: number
          total_advances_recovered_ugx?: number
          total_coffee_payable_ugx?: number
          total_paid_to_suppliers_ugx?: number
          total_supplier_balances_ugx?: number
          updated_at?: string
        }
        Relationships: []
      }
      fuel_voucher_counters: {
        Row: {
          last_number: number
          year: number
        }
        ComputedFields: never
        Insert: {
          last_number?: number
          year: number
        }
        Update: {
          last_number?: number
          year?: number
        }
        Relationships: []
      }
      fuel_vouchers: {
        Row: {
          batch_reference: string | null
          cancelled_at: string | null
          cancelled_reason: string | null
          created_at: string
          driver_name: string | null
          driver_phone: string | null
          fuel_type: string
          id: string
          issued_by_email: string | null
          issued_by_name: string | null
          kind: string
          notes: string | null
          purpose: string | null
          route: string | null
          service_provider: string | null
          status: string
          truck_number: string | null
          updated_at: string
          used_amount: number | null
          used_at: string | null
          used_litres: number | null
          used_provider: string | null
          voucher_number: string
        }
        ComputedFields: never
        Insert: {
          batch_reference?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          created_at?: string
          driver_name?: string | null
          driver_phone?: string | null
          fuel_type?: string
          id?: string
          issued_by_email?: string | null
          issued_by_name?: string | null
          kind?: string
          notes?: string | null
          purpose?: string | null
          route?: string | null
          service_provider?: string | null
          status?: string
          truck_number?: string | null
          updated_at?: string
          used_amount?: number | null
          used_at?: string | null
          used_litres?: number | null
          used_provider?: string | null
          voucher_number?: string
        }
        Update: {
          batch_reference?: string | null
          cancelled_at?: string | null
          cancelled_reason?: string | null
          created_at?: string
          driver_name?: string | null
          driver_phone?: string | null
          fuel_type?: string
          id?: string
          issued_by_email?: string | null
          issued_by_name?: string | null
          kind?: string
          notes?: string | null
          purpose?: string | null
          route?: string | null
          service_provider?: string | null
          status?: string
          truck_number?: string | null
          updated_at?: string
          used_amount?: number | null
          used_at?: string | null
          used_litres?: number | null
          used_provider?: string | null
          voucher_number?: string
        }
        Relationships: []
      }
      generated_receipts: {
        Row: {
          amount: number | null
          charges: number | null
          created_at: string
          description: string | null
          id: string
          metadata: NonNullable<Json>
          payment_method: string | null
          processed_by: string | null
          recipient_email: string | null
          recipient_name: string | null
          recipient_phone: string | null
          reference: string
          source: string
          source_id: string | null
          storage_bucket: string
          storage_path: string
          total: number | null
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          charges?: number | null
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payment_method?: string | null
          processed_by?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          reference: string
          source: string
          source_id?: string | null
          storage_bucket?: string
          storage_path: string
          total?: number | null
          transaction_id?: string | null
        }
        Update: {
          amount?: number | null
          charges?: number | null
          created_at?: string
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payment_method?: string | null
          processed_by?: string | null
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          reference?: string
          source?: string
          source_id?: string | null
          storage_bucket?: string
          storage_path?: string
          total?: number | null
          transaction_id?: string | null
        }
        Relationships: []
      }
      gosentepay_balance: {
        Row: {
          balance: number
          created_at: string
          id: string
          last_transaction_ref: string | null
          last_transaction_type: string | null
          last_updated_by: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          last_transaction_ref?: string | null
          last_transaction_type?: string | null
          last_updated_by?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          last_transaction_ref?: string | null
          last_transaction_type?: string | null
          last_updated_by?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      gosentepay_balance_log: {
        Row: {
          change_amount: number
          change_type: string
          created_at: string
          created_by: string | null
          id: string
          new_balance: number
          notes: string | null
          previous_balance: number
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          change_amount: number
          change_type: string
          created_at?: string
          created_by?: string | null
          id?: string
          new_balance: number
          notes?: string | null
          previous_balance: number
          reference?: string | null
        }
        Update: {
          change_amount?: number
          change_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          new_balance?: number
          notes?: string | null
          previous_balance?: number
          reference?: string | null
        }
        Relationships: []
      }
      gosentepay_payout_receipts: {
        Row: {
          accounted_at: string | null
          accounting_error: string | null
          amount: number
          created_at: string
          provider_fee: number
          reference: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accounted_at?: string | null
          accounting_error?: string | null
          amount: number
          created_at?: string
          provider_fee: number
          reference: string
          status?: string
          updated_at?: string
        }
        Update: {
          accounted_at?: string | null
          accounting_error?: string | null
          amount?: number
          created_at?: string
          provider_fee?: number
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      grn_pay_codes: {
        Row: {
          batch_number: string
          created_at: string
          id: string
          pay_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          created_at?: string
          id?: string
          pay_code: string
          updated_at?: string
        }
        Update: {
          batch_number?: string
          created_at?: string
          id?: string
          pay_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      grn_payment_allocations: {
        Row: {
          amount_ugx: number
          assigned_to_email: string
          assigned_to_name: string | null
          batch_number: string
          coffee_type: string | null
          created_at: string
          id: string
          lot_id: string | null
          notes: string | null
          paid_at: string | null
          paid_by_email: string | null
          pay_code: string | null
          payer_reward_ugx: number
          quantity_kg: number | null
          referred_by_email: string
          referred_by_name: string | null
          referrer_reward_ugx: number
          status: string
          supplier_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_ugx?: number
          assigned_to_email: string
          assigned_to_name?: string | null
          batch_number: string
          coffee_type?: string | null
          created_at?: string
          id?: string
          lot_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by_email?: string | null
          pay_code?: string | null
          payer_reward_ugx?: number
          quantity_kg?: number | null
          referred_by_email: string
          referred_by_name?: string | null
          referrer_reward_ugx?: number
          status?: string
          supplier_name?: string | null
          updated_at?: string
        }
        Update: {
          amount_ugx?: number
          assigned_to_email?: string
          assigned_to_name?: string | null
          batch_number?: string
          coffee_type?: string | null
          created_at?: string
          id?: string
          lot_id?: string | null
          notes?: string | null
          paid_at?: string | null
          paid_by_email?: string | null
          pay_code?: string | null
          payer_reward_ugx?: number
          quantity_kg?: number | null
          referred_by_email?: string
          referred_by_name?: string | null
          referrer_reward_ugx?: number
          status?: string
          supplier_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      grn_print_log: {
        Row: {
          batch_number: string | null
          first_printed_at: string
          id: string
          last_printed_at: string
          lot_id: string
          print_count: number
          printed_by_email: string | null
          printed_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          batch_number?: string | null
          first_printed_at?: string
          id?: string
          last_printed_at?: string
          lot_id: string
          print_count?: number
          printed_by_email?: string | null
          printed_by_name?: string | null
        }
        Update: {
          batch_number?: string | null
          first_printed_at?: string
          id?: string
          last_printed_at?: string
          lot_id?: string
          print_count?: number
          printed_by_email?: string | null
          printed_by_name?: string | null
        }
        Relationships: []
      }
      group_call_participants: {
        Row: {
          call_id: string
          created_at: string
          id: string
          joined_at: string | null
          left_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          call_id: string
          created_at?: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          call_id?: string
          created_at?: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_call_participants_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "group_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      group_calls: {
        Row: {
          call_type: string
          conversation_id: string | null
          created_at: string
          ended_at: string | null
          host_id: string
          id: string
          started_at: string
          status: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          call_type: string
          conversation_id?: string | null
          created_at?: string
          ended_at?: string | null
          host_id: string
          id?: string
          started_at?: string
          status?: string
          title?: string | null
        }
        Update: {
          call_type?: string
          conversation_id?: string | null
          created_at?: string
          ended_at?: string | null
          host_id?: string
          id?: string
          started_at?: string
          status?: string
          title?: string | null
        }
        Relationships: []
      }
      guarantor_recovery_appeals: {
        Row: {
          borrower_charged: number
          borrower_email: string | null
          borrower_name: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          guarantor_email: string | null
          guarantor_name: string | null
          guarantor_user_id: string
          id: string
          loan_id: string
          penalty_amount: number
          reason: string
          recovered_amount: number
          recovery_reference: string | null
          refund_amount: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          borrower_charged?: number
          borrower_email?: string | null
          borrower_name?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          guarantor_email?: string | null
          guarantor_name?: string | null
          guarantor_user_id: string
          id?: string
          loan_id: string
          penalty_amount?: number
          reason: string
          recovered_amount: number
          recovery_reference?: string | null
          refund_amount?: number
          status?: string
          updated_at?: string
        }
        Update: {
          borrower_charged?: number
          borrower_email?: string | null
          borrower_name?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          guarantor_email?: string | null
          guarantor_name?: string | null
          guarantor_user_id?: string
          id?: string
          loan_id?: string
          penalty_amount?: number
          reason?: string
          recovered_amount?: number
          recovery_reference?: string | null
          refund_amount?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guarantor_recovery_appeals_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      instant_withdrawals: {
        Row: {
          admin_approved_at: string | null
          admin_approved_by: string | null
          amount: number
          completed_at: string | null
          created_at: string | null
          finance_released_at: string | null
          finance_released_by: string | null
          id: string
          last_error: string | null
          ledger_reference: string | null
          payment_provider: string | null
          payout_ref: string | null
          payout_status: string | null
          phone_number: string
          provider_evidence: Json | null
          provider_outcome: string | null
          user_id: string
          wallet_restored: number | null
        }
        ComputedFields: never
        Insert: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount: number
          completed_at?: string | null
          created_at?: string | null
          finance_released_at?: string | null
          finance_released_by?: string | null
          id?: string
          last_error?: string | null
          ledger_reference?: string | null
          payment_provider?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          phone_number: string
          provider_evidence?: Json | null
          provider_outcome?: string | null
          user_id: string
          wallet_restored?: number | null
        }
        Update: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          amount?: number
          completed_at?: string | null
          created_at?: string | null
          finance_released_at?: string | null
          finance_released_by?: string | null
          id?: string
          last_error?: string | null
          ledger_reference?: string | null
          payment_provider?: string | null
          payout_ref?: string | null
          payout_status?: string | null
          phone_number?: string
          provider_evidence?: Json | null
          provider_outcome?: string | null
          user_id?: string
          wallet_restored?: number | null
        }
        Relationships: []
      }
      inventory_batch_sales: {
        Row: {
          batch_id: string
          created_at: string
          customer_name: string | null
          id: string
          kilograms_deducted: number
          sale_date: string
          sale_transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          customer_name?: string | null
          id?: string
          kilograms_deducted: number
          sale_date?: string
          sale_transaction_id?: string | null
        }
        Update: {
          batch_id?: string
          created_at?: string
          customer_name?: string | null
          id?: string
          kilograms_deducted?: number
          sale_date?: string
          sale_transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_batch_sales_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batch_sales_sale_transaction_id_fkey"
            columns: ["sale_transaction_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_batch_sources: {
        Row: {
          batch_id: string
          coffee_record_id: string
          created_at: string
          eudr_batch_id: string | null
          eudr_document_id: string | null
          eudr_traced: boolean | null
          eudr_traced_at: string | null
          id: string
          kilograms: number
          purchase_date: string
          supplier_name: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          coffee_record_id: string
          created_at?: string
          eudr_batch_id?: string | null
          eudr_document_id?: string | null
          eudr_traced?: boolean | null
          eudr_traced_at?: string | null
          id?: string
          kilograms: number
          purchase_date: string
          supplier_name: string
        }
        Update: {
          batch_id?: string
          coffee_record_id?: string
          created_at?: string
          eudr_batch_id?: string | null
          eudr_document_id?: string | null
          eudr_traced?: boolean | null
          eudr_traced_at?: string | null
          id?: string
          kilograms?: number
          purchase_date?: string
          supplier_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_batch_sources_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batch_sources_eudr_batch_id_fkey"
            columns: ["eudr_batch_id"]
            isOneToOne: false
            referencedRelation: "eudr_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batch_sources_eudr_document_id_fkey"
            columns: ["eudr_document_id"]
            isOneToOne: false
            referencedRelation: "eudr_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_batches: {
        Row: {
          batch_code: string
          batch_date: string
          coffee_type: string
          created_at: string
          id: string
          remaining_kilograms: number
          sold_out_at: string | null
          status: string
          target_capacity: number
          total_kilograms: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_code: string
          batch_date?: string
          coffee_type: string
          created_at?: string
          id?: string
          remaining_kilograms?: number
          sold_out_at?: string | null
          status?: string
          target_capacity?: number
          total_kilograms?: number
          updated_at?: string
        }
        Update: {
          batch_code?: string
          batch_date?: string
          coffee_type?: string
          created_at?: string
          id?: string
          remaining_kilograms?: number
          sold_out_at?: string | null
          status?: string
          target_capacity?: number
          total_kilograms?: number
          updated_at?: string
        }
        Relationships: []
      }
      inventory_items: {
        Row: {
          batch_numbers: string[] | null
          coffee_type: string
          created_at: string
          id: string
          last_updated: string
          location: string
          status: string
          total_bags: number
          total_kilograms: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_numbers?: string[] | null
          coffee_type: string
          created_at?: string
          id?: string
          last_updated?: string
          location?: string
          status?: string
          total_bags?: number
          total_kilograms?: number
          updated_at?: string
        }
        Update: {
          batch_numbers?: string[] | null
          coffee_type?: string
          created_at?: string
          id?: string
          last_updated?: string
          location?: string
          status?: string
          total_bags?: number
          total_kilograms?: number
          updated_at?: string
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          coffee_record_id: string
          created_at: string
          created_by: string
          id: string
          movement_type: string
          notes: string | null
          quantity_kg: number
          reference_id: string | null
          reference_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coffee_record_id: string
          created_at?: string
          created_by: string
          id?: string
          movement_type: string
          notes?: string | null
          quantity_kg: number
          reference_id?: string | null
          reference_type?: string | null
          updated_at?: string
        }
        Update: {
          coffee_record_id?: string
          created_at?: string
          created_by?: string
          id?: string
          movement_type?: string
          notes?: string | null
          quantity_kg?: number
          reference_id?: string | null
          reference_type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      investments: {
        Row: {
          amount: number
          created_at: string
          earned_interest: number
          employee_name: string
          id: string
          interest_rate: number
          maturity_date: string
          maturity_months: number
          reduced_rate: number
          start_date: string
          status: string
          total_payout: number
          updated_at: string
          user_email: string
          user_id: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          earned_interest?: number
          employee_name?: string
          id?: string
          interest_rate?: number
          maturity_date?: string
          maturity_months?: number
          reduced_rate?: number
          start_date?: string
          status?: string
          total_payout?: number
          updated_at?: string
          user_email: string
          user_id: string
          withdrawn_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          earned_interest?: number
          employee_name?: string
          id?: string
          interest_rate?: number
          maturity_date?: string
          maturity_months?: number
          reduced_rate?: number
          start_date?: string
          status?: string
          total_payout?: number
          updated_at?: string
          user_email?: string
          user_id?: string
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount_paid: number
          balance: number
          created_at: string
          customer_name: string
          description: string | null
          due_date: string | null
          id: string
          invoice_date: string
          invoice_number: string
          notes: string | null
          status: string
          subtotal: number
          tax: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance?: number
          created_at?: string
          customer_name: string
          description?: string | null
          due_date?: string | null
          id?: string
          invoice_date: string
          invoice_number: string
          notes?: string | null
          status?: string
          subtotal?: number
          tax?: number
          total?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          balance?: number
          created_at?: string
          customer_name?: string
          description?: string | null
          due_date?: string | null
          id?: string
          invoice_date?: string
          invoice_number?: string
          notes?: string | null
          status?: string
          subtotal?: number
          tax?: number
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      job_applications: {
        Row: {
          address: string | null
          applicant_name: string
          availability_date: string | null
          cover_letter: string | null
          created_at: string
          created_by: string
          current_employer: string | null
          current_position: string | null
          cv_filename: string | null
          cv_url: string | null
          date_of_birth: string | null
          education_level: string | null
          email: string | null
          expected_salary: number | null
          gender: string | null
          id: string
          institution: string | null
          job_applied_for: string
          national_id: string | null
          notes: string | null
          opening_id: string | null
          phone: string
          ref_code: string
          referees: string | null
          source: string | null
          status: string
          terms_accepted_at: string | null
          updated_at: string
          years_experience: number | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          applicant_name: string
          availability_date?: string | null
          cover_letter?: string | null
          created_at?: string
          created_by: string
          current_employer?: string | null
          current_position?: string | null
          cv_filename?: string | null
          cv_url?: string | null
          date_of_birth?: string | null
          education_level?: string | null
          email?: string | null
          expected_salary?: number | null
          gender?: string | null
          id?: string
          institution?: string | null
          job_applied_for: string
          national_id?: string | null
          notes?: string | null
          opening_id?: string | null
          phone: string
          ref_code: string
          referees?: string | null
          source?: string | null
          status?: string
          terms_accepted_at?: string | null
          updated_at?: string
          years_experience?: number | null
        }
        Update: {
          address?: string | null
          applicant_name?: string
          availability_date?: string | null
          cover_letter?: string | null
          created_at?: string
          created_by?: string
          current_employer?: string | null
          current_position?: string | null
          cv_filename?: string | null
          cv_url?: string | null
          date_of_birth?: string | null
          education_level?: string | null
          email?: string | null
          expected_salary?: number | null
          gender?: string | null
          id?: string
          institution?: string | null
          job_applied_for?: string
          national_id?: string | null
          notes?: string | null
          opening_id?: string | null
          phone?: string
          ref_code?: string
          referees?: string | null
          source?: string | null
          status?: string
          terms_accepted_at?: string | null
          updated_at?: string
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_openings: {
        Row: {
          closing_date: string | null
          created_at: string
          created_by: string | null
          department: string | null
          employment_type: string | null
          id: string
          is_open: boolean
          location: string | null
          requirements: string | null
          responsibilities: string | null
          salary_range: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closing_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          employment_type?: string | null
          id?: string
          is_open?: boolean
          location?: string | null
          requirements?: string | null
          responsibilities?: string | null
          salary_range?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          closing_date?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          employment_type?: string | null
          id?: string
          is_open?: boolean
          location?: string | null
          requirements?: string | null
          responsibilities?: string | null
          salary_range?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          entry_date: string
          id: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          reference?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          reference?: string | null
        }
        Relationships: []
      }
      journal_entry_lines: {
        Row: {
          account_id: string
          credit: number
          debit: number
          id: string
          journal_entry_id: string
          line_description: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          credit?: number
          debit?: number
          id?: string
          journal_entry_id: string
          line_description?: string | null
        }
        Update: {
          account_id?: string
          credit?: number
          debit?: number
          id?: string
          journal_entry_id?: string
          line_description?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          amount: number
          created_at: string
          entry_type: string
          id: string
          is_hidden: boolean
          metadata: Json | null
          reference: string
          source_category: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          entry_type: string
          id?: string
          is_hidden?: boolean
          metadata?: Json | null
          reference: string
          source_category?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          entry_type?: string
          id?: string
          is_hidden?: boolean
          metadata?: Json | null
          reference?: string
          source_category?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      loan_appeal_votes: {
        Row: {
          admin_email: string | null
          admin_id: string
          appeal_id: string
          counter_amount: number | null
          counter_term_months: number | null
          created_at: string
          id: string
          reason: string
          vote_type: string
        }
        ComputedFields: never
        Insert: {
          admin_email?: string | null
          admin_id: string
          appeal_id: string
          counter_amount?: number | null
          counter_term_months?: number | null
          created_at?: string
          id?: string
          reason: string
          vote_type: string
        }
        Update: {
          admin_email?: string | null
          admin_id?: string
          appeal_id?: string
          counter_amount?: number | null
          counter_term_months?: number | null
          created_at?: string
          id?: string
          reason?: string
          vote_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_appeal_votes_appeal_id_fkey"
            columns: ["appeal_id"]
            isOneToOne: false
            referencedRelation: "loan_appeals"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_appeals: {
        Row: {
          created_at: string
          decided_at: string | null
          employee_email: string
          employee_name: string | null
          evaluation_snapshot: NonNullable<Json>
          expires_at: string
          final_amount: number | null
          final_decision: string | null
          final_term_months: number | null
          guarantor_email: string | null
          guarantor_id: string | null
          guarantor_name: string | null
          guarantor_phone: string | null
          guarantor2_email: string | null
          guarantor2_id: string | null
          guarantor2_name: string | null
          guarantor2_phone: string | null
          id: string
          justification: string
          loan_evaluation_id: string | null
          loan_type: string
          offered_amount: number
          requested_amount: number
          requested_term_months: number
          resulting_loan_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          employee_email: string
          employee_name?: string | null
          evaluation_snapshot?: NonNullable<Json>
          expires_at?: string
          final_amount?: number | null
          final_decision?: string | null
          final_term_months?: number | null
          guarantor_email?: string | null
          guarantor_id?: string | null
          guarantor_name?: string | null
          guarantor_phone?: string | null
          guarantor2_email?: string | null
          guarantor2_id?: string | null
          guarantor2_name?: string | null
          guarantor2_phone?: string | null
          id?: string
          justification: string
          loan_evaluation_id?: string | null
          loan_type: string
          offered_amount?: number
          requested_amount: number
          requested_term_months: number
          resulting_loan_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          employee_email?: string
          employee_name?: string | null
          evaluation_snapshot?: NonNullable<Json>
          expires_at?: string
          final_amount?: number | null
          final_decision?: string | null
          final_term_months?: number | null
          guarantor_email?: string | null
          guarantor_id?: string | null
          guarantor_name?: string | null
          guarantor_phone?: string | null
          guarantor2_email?: string | null
          guarantor2_id?: string | null
          guarantor2_name?: string | null
          guarantor2_phone?: string | null
          id?: string
          justification?: string
          loan_evaluation_id?: string | null
          loan_type?: string
          offered_amount?: number
          requested_amount?: number
          requested_term_months?: number
          resulting_loan_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_appeals_loan_evaluation_id_fkey"
            columns: ["loan_evaluation_id"]
            isOneToOne: false
            referencedRelation: "loan_evaluations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_appeals_resulting_loan_id_fkey"
            columns: ["resulting_loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_evaluations: {
        Row: {
          applied_loan_id: string | null
          created_at: string
          decision: string
          employee_email: string
          employee_name: string | null
          factors: NonNullable<Json>
          fee_amount: number
          fee_charge_method: string | null
          fee_charged: boolean
          fee_charged_at: string | null
          history_summary: NonNullable<Json>
          id: string
          max_limit: number
          recommended_amount: number
          recommended_duration_months: number | null
          recommended_loan_type: string | null
          risk_score: number
          salary: number
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          applied_loan_id?: string | null
          created_at?: string
          decision: string
          employee_email: string
          employee_name?: string | null
          factors?: NonNullable<Json>
          fee_amount?: number
          fee_charge_method?: string | null
          fee_charged?: boolean
          fee_charged_at?: string | null
          history_summary?: NonNullable<Json>
          id?: string
          max_limit?: number
          recommended_amount?: number
          recommended_duration_months?: number | null
          recommended_loan_type?: string | null
          risk_score?: number
          salary?: number
          valid_until?: string
        }
        Update: {
          applied_loan_id?: string | null
          created_at?: string
          decision?: string
          employee_email?: string
          employee_name?: string | null
          factors?: NonNullable<Json>
          fee_amount?: number
          fee_charge_method?: string | null
          fee_charged?: boolean
          fee_charged_at?: string | null
          history_summary?: NonNullable<Json>
          id?: string
          max_limit?: number
          recommended_amount?: number
          recommended_duration_months?: number | null
          recommended_loan_type?: string | null
          risk_score?: number
          salary?: number
          valid_until?: string
        }
        Relationships: []
      }
      loan_penalty_waivers: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          created_at: string
          id: string
          loan_id: string
          penalty_after: number
          penalty_before: number
          reason: string
          waived_by: string
          waived_by_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          created_at?: string
          id?: string
          loan_id: string
          penalty_after: number
          penalty_before: number
          reason: string
          waived_by: string
          waived_by_name: string
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          created_at?: string
          id?: string
          loan_id?: string
          penalty_after?: number
          penalty_before?: number
          reason?: string
          waived_by?: string
          waived_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_penalty_waivers_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_repayment_requests: {
        Row: {
          amount: number
          borrower_user_id: string
          created_at: string
          decided_at: string | null
          expires_at: string
          id: string
          loan_id: string
          paid_amount: number | null
          reference: string
          requested_by: string
          requested_by_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          borrower_user_id: string
          created_at?: string
          decided_at?: string | null
          expires_at?: string
          id?: string
          loan_id: string
          paid_amount?: number | null
          reference: string
          requested_by: string
          requested_by_name: string
          status?: string
        }
        Update: {
          amount?: number
          borrower_user_id?: string
          created_at?: string
          decided_at?: string | null
          expires_at?: string
          id?: string
          loan_id?: string
          paid_amount?: number | null
          reference?: string
          requested_by?: string
          requested_by_name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_repayment_requests_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_repayments: {
        Row: {
          amount_due: number
          amount_paid: number | null
          created_at: string
          deducted_from: string | null
          due_date: string
          id: string
          installment_number: number
          loan_id: string
          overdue_days: number | null
          paid_date: string | null
          payment_reference: string | null
          penalty_applied: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_due: number
          amount_paid?: number | null
          created_at?: string
          deducted_from?: string | null
          due_date: string
          id?: string
          installment_number: number
          loan_id: string
          overdue_days?: number | null
          paid_date?: string | null
          payment_reference?: string | null
          penalty_applied?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number | null
          created_at?: string
          deducted_from?: string | null
          due_date?: string
          id?: string
          installment_number?: number
          loan_id?: string
          overdue_days?: number | null
          paid_date?: string | null
          payment_reference?: string | null
          penalty_applied?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_repayments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          admin_approved: boolean | null
          admin_approved_at: string | null
          admin_approved_by: string | null
          admin_rejection_reason: string | null
          appeal_admin_voters: Json | null
          appeal_id: string | null
          approved_via_appeal: boolean
          counter_offer_amount: number | null
          counter_offer_at: string | null
          counter_offer_by: string | null
          counter_offer_comments: string | null
          created_at: string
          daily_interest_rate: number | null
          disbursed_amount: number | null
          duration_months: number
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone: string | null
          end_date: string | null
          guarantor_approval_code: string | null
          guarantor_approved: boolean | null
          guarantor_approved_at: string | null
          guarantor_declined: boolean | null
          guarantor_email: string | null
          guarantor_id: string | null
          guarantor_name: string | null
          guarantor_phone: string | null
          guarantor2_approval_code: string | null
          guarantor2_approved: boolean | null
          guarantor2_approved_at: string | null
          guarantor2_declined: boolean | null
          guarantor2_email: string | null
          guarantor2_id: string | null
          guarantor2_name: string | null
          guarantor2_phone: string | null
          id: string
          interest_rate: number
          is_defaulted: boolean | null
          is_topup: boolean | null
          loan_amount: number
          loan_type: string
          missed_installments: number | null
          monthly_installment: number
          next_deduction_date: string | null
          original_loan_amount: number | null
          paid_amount: number | null
          parent_loan_id: string | null
          penalty_amount: number | null
          remaining_balance: number
          repayment_frequency: string
          revision_amount: number | null
          revision_at: string | null
          revision_by: string | null
          revision_declined_reason: string | null
          revision_duration_months: number | null
          revision_frequency: string | null
          revision_installment: number | null
          revision_note: string | null
          revision_signature: string | null
          revision_signed_at: string | null
          revision_terms_version: string | null
          revision_total_repayable: number | null
          risk_cover_fee: number
          risk_cover_rate: number
          start_date: string | null
          status: string
          terms_accepted: boolean
          terms_accepted_at: string | null
          terms_signature: string | null
          terms_version: string | null
          topup_installment_deduction: number
          topup_rollover_amount: number | null
          topup_settled_installments: NonNullable<Json>
          total_repayable: number
          total_weeks: number | null
          updated_at: string
          weekly_installment: number | null
        }
        ComputedFields: never
        Insert: {
          admin_approved?: boolean | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          admin_rejection_reason?: string | null
          appeal_admin_voters?: Json | null
          appeal_id?: string | null
          approved_via_appeal?: boolean
          counter_offer_amount?: number | null
          counter_offer_at?: string | null
          counter_offer_by?: string | null
          counter_offer_comments?: string | null
          created_at?: string
          daily_interest_rate?: number | null
          disbursed_amount?: number | null
          duration_months: number
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone?: string | null
          end_date?: string | null
          guarantor_approval_code?: string | null
          guarantor_approved?: boolean | null
          guarantor_approved_at?: string | null
          guarantor_declined?: boolean | null
          guarantor_email?: string | null
          guarantor_id?: string | null
          guarantor_name?: string | null
          guarantor_phone?: string | null
          guarantor2_approval_code?: string | null
          guarantor2_approved?: boolean | null
          guarantor2_approved_at?: string | null
          guarantor2_declined?: boolean | null
          guarantor2_email?: string | null
          guarantor2_id?: string | null
          guarantor2_name?: string | null
          guarantor2_phone?: string | null
          id?: string
          interest_rate: number
          is_defaulted?: boolean | null
          is_topup?: boolean | null
          loan_amount: number
          loan_type?: string
          missed_installments?: number | null
          monthly_installment: number
          next_deduction_date?: string | null
          original_loan_amount?: number | null
          paid_amount?: number | null
          parent_loan_id?: string | null
          penalty_amount?: number | null
          remaining_balance: number
          repayment_frequency?: string
          revision_amount?: number | null
          revision_at?: string | null
          revision_by?: string | null
          revision_declined_reason?: string | null
          revision_duration_months?: number | null
          revision_frequency?: string | null
          revision_installment?: number | null
          revision_note?: string | null
          revision_signature?: string | null
          revision_signed_at?: string | null
          revision_terms_version?: string | null
          revision_total_repayable?: number | null
          risk_cover_fee?: number
          risk_cover_rate?: number
          start_date?: string | null
          status?: string
          terms_accepted?: boolean
          terms_accepted_at?: string | null
          terms_signature?: string | null
          terms_version?: string | null
          topup_installment_deduction?: number
          topup_rollover_amount?: number | null
          topup_settled_installments?: NonNullable<Json>
          total_repayable: number
          total_weeks?: number | null
          updated_at?: string
          weekly_installment?: number | null
        }
        Update: {
          admin_approved?: boolean | null
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          admin_rejection_reason?: string | null
          appeal_admin_voters?: Json | null
          appeal_id?: string | null
          approved_via_appeal?: boolean
          counter_offer_amount?: number | null
          counter_offer_at?: string | null
          counter_offer_by?: string | null
          counter_offer_comments?: string | null
          created_at?: string
          daily_interest_rate?: number | null
          disbursed_amount?: number | null
          duration_months?: number
          employee_email?: string
          employee_id?: string
          employee_name?: string
          employee_phone?: string | null
          end_date?: string | null
          guarantor_approval_code?: string | null
          guarantor_approved?: boolean | null
          guarantor_approved_at?: string | null
          guarantor_declined?: boolean | null
          guarantor_email?: string | null
          guarantor_id?: string | null
          guarantor_name?: string | null
          guarantor_phone?: string | null
          guarantor2_approval_code?: string | null
          guarantor2_approved?: boolean | null
          guarantor2_approved_at?: string | null
          guarantor2_declined?: boolean | null
          guarantor2_email?: string | null
          guarantor2_id?: string | null
          guarantor2_name?: string | null
          guarantor2_phone?: string | null
          id?: string
          interest_rate?: number
          is_defaulted?: boolean | null
          is_topup?: boolean | null
          loan_amount?: number
          loan_type?: string
          missed_installments?: number | null
          monthly_installment?: number
          next_deduction_date?: string | null
          original_loan_amount?: number | null
          paid_amount?: number | null
          parent_loan_id?: string | null
          penalty_amount?: number | null
          remaining_balance?: number
          repayment_frequency?: string
          revision_amount?: number | null
          revision_at?: string | null
          revision_by?: string | null
          revision_declined_reason?: string | null
          revision_duration_months?: number | null
          revision_frequency?: string | null
          revision_installment?: number | null
          revision_note?: string | null
          revision_signature?: string | null
          revision_signed_at?: string | null
          revision_terms_version?: string | null
          revision_total_repayable?: number | null
          risk_cover_fee?: number
          risk_cover_rate?: number
          start_date?: string | null
          status?: string
          terms_accepted?: boolean
          terms_accepted_at?: string | null
          terms_signature?: string | null
          terms_version?: string | null
          topup_installment_deduction?: number
          topup_rollover_amount?: number | null
          topup_settled_installments?: NonNullable<Json>
          total_repayable?: number
          total_weeks?: number | null
          updated_at?: string
          weekly_installment?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loans_appeal_id_fkey"
            columns: ["appeal_id"]
            isOneToOne: false
            referencedRelation: "loan_appeals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loans_parent_loan_id_fkey"
            columns: ["parent_loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      location_tracking_logs: {
        Row: {
          created_at: string
          device_model: string | null
          employee_email: string | null
          employee_name: string | null
          id: string
          ip_address: string | null
          latitude: number
          location_address: string | null
          longitude: number
          recorded_at: string
          tracking_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_model?: string | null
          employee_email?: string | null
          employee_name?: string | null
          id?: string
          ip_address?: string | null
          latitude: number
          location_address?: string | null
          longitude: number
          recorded_at?: string
          tracking_date?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_model?: string | null
          employee_email?: string | null
          employee_name?: string | null
          id?: string
          ip_address?: string | null
          latitude?: number
          location_address?: string | null
          longitude?: number
          recorded_at?: string
          tracking_date?: string
          user_id?: string
        }
        Relationships: []
      }
      login_tokens: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          phone: string
          token: string
          used: boolean
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          phone: string
          token: string
          used?: boolean
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          phone?: string
          token?: string
          used?: boolean
        }
        Relationships: []
      }
      login_verification_codes: {
        Row: {
          attempts: number | null
          created_at: string | null
          expires_at: string
          id: string
          phone_number: string
          user_id: string
          verification_code: string
          verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          created_at?: string | null
          expires_at?: string
          id?: string
          phone_number: string
          user_id: string
          verification_code: string
          verified?: boolean | null
        }
        Update: {
          attempts?: number | null
          created_at?: string | null
          expires_at?: string
          id?: string
          phone_number?: string
          user_id?: string
          verification_code?: string
          verified?: boolean | null
        }
        Relationships: []
      }
      logistics_shipments: {
        Row: {
          actual_arrival: string | null
          buyer_name: string
          contract_ref: string | null
          created_at: string
          destination: string
          dispatch_date: string | null
          expected_arrival: string | null
          id: string
          notes: string | null
          origin: string
          shipment_ref: string
          status: string
          total_bags: number
          total_kg: number
          transporter: string | null
          updated_at: string
          vehicle: string | null
        }
        ComputedFields: never
        Insert: {
          actual_arrival?: string | null
          buyer_name: string
          contract_ref?: string | null
          created_at?: string
          destination: string
          dispatch_date?: string | null
          expected_arrival?: string | null
          id?: string
          notes?: string | null
          origin: string
          shipment_ref: string
          status?: string
          total_bags?: number
          total_kg?: number
          transporter?: string | null
          updated_at?: string
          vehicle?: string | null
        }
        Update: {
          actual_arrival?: string | null
          buyer_name?: string
          contract_ref?: string | null
          created_at?: string
          destination?: string
          dispatch_date?: string | null
          expected_arrival?: string | null
          id?: string
          notes?: string | null
          origin?: string
          shipment_ref?: string
          status?: string
          total_bags?: number
          total_kg?: number
          transporter?: string | null
          updated_at?: string
          vehicle?: string | null
        }
        Relationships: []
      }
      loyalty_arrears_receipts: {
        Row: {
          accrual_ids: string[]
          amount: number
          claimed_at: string | null
          created_at: string
          email_result: Json | null
          email_state: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          items: number
          ledger_id: string
          ledger_reference: string
          period_from: string
          period_to: string
          run_id: string
          sms_result: Json | null
          sms_state: string
          updated_at: string
          wallet_user_id: string
        }
        ComputedFields: never
        Insert: {
          accrual_ids: string[]
          amount: number
          claimed_at?: string | null
          created_at?: string
          email_result?: Json | null
          email_state?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          items: number
          ledger_id: string
          ledger_reference: string
          period_from: string
          period_to: string
          run_id: string
          sms_result?: Json | null
          sms_state?: string
          updated_at?: string
          wallet_user_id: string
        }
        Update: {
          accrual_ids?: string[]
          amount?: number
          claimed_at?: string | null
          created_at?: string
          email_result?: Json | null
          email_state?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          items?: number
          ledger_id?: string
          ledger_reference?: string
          period_from?: string
          period_to?: string
          run_id?: string
          sms_result?: Json | null
          sms_state?: string
          updated_at?: string
          wallet_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_arrears_receipts_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_arrears_receipts_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "loyalty_arrears_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_arrears_runs: {
        Row: {
          authorized_by: string
          captured_before: string
          created_at: string
          credited_amount: number
          credited_recipients: number
          cutoff_date: string
          expected_amount: number
          expected_items: number
          id: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          authorized_by: string
          captured_before: string
          created_at?: string
          credited_amount?: number
          credited_recipients?: number
          cutoff_date: string
          expected_amount: number
          expected_items: number
          id?: string
          snapshot: NonNullable<Json>
          snapshot_hash: string
          status?: string
          updated_at?: string
        }
        Update: {
          authorized_by?: string
          captured_before?: string
          created_at?: string
          credited_amount?: number
          credited_recipients?: number
          cutoff_date?: string
          expected_amount?: number
          expected_items?: number
          id?: string
          snapshot?: NonNullable<Json>
          snapshot_hash?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      loyalty_daily_accruals: {
        Row: {
          accrual_date: string
          activity_type: string | null
          amount: number
          created_at: string
          credited: boolean
          credited_at: string | null
          form_name: string | null
          id: string
          ledger_reference: string | null
          metadata: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accrual_date?: string
          activity_type?: string | null
          amount?: number
          created_at?: string
          credited?: boolean
          credited_at?: string | null
          form_name?: string | null
          id?: string
          ledger_reference?: string | null
          metadata?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          accrual_date?: string
          activity_type?: string | null
          amount?: number
          created_at?: string
          credited?: boolean
          credited_at?: string | null
          form_name?: string | null
          id?: string
          ledger_reference?: string | null
          metadata?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lunch_allowance_batches: {
        Row: {
          admin_approved_at: string | null
          admin_approved_by: string | null
          allowance_date: string
          amount_per_person: number
          created_at: string
          created_by_email: string
          created_by_name: string | null
          fee_per_person: number
          finance_released_at: string | null
          finance_released_by: string | null
          id: string
          notes: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          allowance_date: string
          amount_per_person?: number
          created_at?: string
          created_by_email: string
          created_by_name?: string | null
          fee_per_person?: number
          finance_released_at?: string | null
          finance_released_by?: string | null
          id?: string
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          allowance_date?: string
          amount_per_person?: number
          created_at?: string
          created_by_email?: string
          created_by_name?: string | null
          fee_per_person?: number
          finance_released_at?: string | null
          finance_released_by?: string | null
          id?: string
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      lunch_allowance_items: {
        Row: {
          amount: number
          batch_id: string
          created_at: string
          employee_email: string | null
          employee_id: string
          employee_name: string
          error: string | null
          id: string
          phone: string
          provider_ref: string | null
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          batch_id: string
          created_at?: string
          employee_email?: string | null
          employee_id: string
          employee_name: string
          error?: string | null
          id?: string
          phone: string
          provider_ref?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          batch_id?: string
          created_at?: string
          employee_email?: string | null
          employee_id?: string
          employee_name?: string
          error?: string | null
          id?: string
          phone?: string
          provider_ref?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lunch_allowance_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "lunch_allowance_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      market_data: {
        Row: {
          change_percentage: number | null
          coffee_type: string
          created_at: string
          date_recorded: string
          exchange_rate: number
          id: string
          market_source: string
          price_ugx: number
          price_usd: number
          trend: string | null
        }
        ComputedFields: never
        Insert: {
          change_percentage?: number | null
          coffee_type: string
          created_at?: string
          date_recorded?: string
          exchange_rate: number
          id?: string
          market_source: string
          price_ugx: number
          price_usd: number
          trend?: string | null
        }
        Update: {
          change_percentage?: number | null
          coffee_type?: string
          created_at?: string
          date_recorded?: string
          exchange_rate?: number
          id?: string
          market_source?: string
          price_ugx?: number
          price_usd?: number
          trend?: string | null
        }
        Relationships: []
      }
      market_intelligence_reports: {
        Row: {
          analyst_name: string
          approved_at: string | null
          buyer_aggressiveness: string | null
          buyer_demand_level: string | null
          closing_price: number | null
          coffee_type: string
          compliance_risks: string | null
          created_at: string
          factory_intake_volume: number | null
          global_supply_trend: string | null
          highest_price: number | null
          id: string
          key_market_drivers: string[] | null
          lowest_price: number | null
          market_direction: string
          market_momentum: string | null
          market_reference: string
          market_risks: string | null
          market_screenshot_url: string | null
          medium_term_outlook: string | null
          monthly_comparison: string | null
          narrative_summary: string | null
          opening_price: number | null
          operational_risks: string | null
          outlook_supporting_reasons: string | null
          prepared_by: string
          price_change_percent: number | null
          price_movement_interpretation: string | null
          recommended_action: string | null
          recommended_price_range_max: number | null
          recommended_price_range_min: number | null
          regional_supply_trend: string | null
          report_date: string
          reporting_period: string
          reviewed_by: string | null
          risk_level: string | null
          selling_pressure: string | null
          short_term_outlook: string | null
          updated_at: string
          volume_strategy: string | null
          weekly_comparison: string | null
          yesterday_comparison: string | null
        }
        ComputedFields: never
        Insert: {
          analyst_name: string
          approved_at?: string | null
          buyer_aggressiveness?: string | null
          buyer_demand_level?: string | null
          closing_price?: number | null
          coffee_type: string
          compliance_risks?: string | null
          created_at?: string
          factory_intake_volume?: number | null
          global_supply_trend?: string | null
          highest_price?: number | null
          id?: string
          key_market_drivers?: string[] | null
          lowest_price?: number | null
          market_direction?: string
          market_momentum?: string | null
          market_reference?: string
          market_risks?: string | null
          market_screenshot_url?: string | null
          medium_term_outlook?: string | null
          monthly_comparison?: string | null
          narrative_summary?: string | null
          opening_price?: number | null
          operational_risks?: string | null
          outlook_supporting_reasons?: string | null
          prepared_by: string
          price_change_percent?: number | null
          price_movement_interpretation?: string | null
          recommended_action?: string | null
          recommended_price_range_max?: number | null
          recommended_price_range_min?: number | null
          regional_supply_trend?: string | null
          report_date: string
          reporting_period?: string
          reviewed_by?: string | null
          risk_level?: string | null
          selling_pressure?: string | null
          short_term_outlook?: string | null
          updated_at?: string
          volume_strategy?: string | null
          weekly_comparison?: string | null
          yesterday_comparison?: string | null
        }
        Update: {
          analyst_name?: string
          approved_at?: string | null
          buyer_aggressiveness?: string | null
          buyer_demand_level?: string | null
          closing_price?: number | null
          coffee_type?: string
          compliance_risks?: string | null
          created_at?: string
          factory_intake_volume?: number | null
          global_supply_trend?: string | null
          highest_price?: number | null
          id?: string
          key_market_drivers?: string[] | null
          lowest_price?: number | null
          market_direction?: string
          market_momentum?: string | null
          market_reference?: string
          market_risks?: string | null
          market_screenshot_url?: string | null
          medium_term_outlook?: string | null
          monthly_comparison?: string | null
          narrative_summary?: string | null
          opening_price?: number | null
          operational_risks?: string | null
          outlook_supporting_reasons?: string | null
          prepared_by?: string
          price_change_percent?: number | null
          price_movement_interpretation?: string | null
          recommended_action?: string | null
          recommended_price_range_max?: number | null
          recommended_price_range_min?: number | null
          regional_supply_trend?: string | null
          report_date?: string
          reporting_period?: string
          reviewed_by?: string | null
          risk_level?: string | null
          selling_pressure?: string | null
          short_term_outlook?: string | null
          updated_at?: string
          volume_strategy?: string | null
          weekly_comparison?: string | null
          yesterday_comparison?: string | null
        }
        Relationships: []
      }
      market_prices: {
        Row: {
          arabica_buying_price: number | null
          arabica_fm: number | null
          arabica_moisture: number | null
          arabica_outturn: number | null
          created_at: string | null
          drugar_local: number
          exchange_rate: number
          ice_arabica: number
          id: string
          kyarumba_ordinary: number | null
          kyarumba_sorted: number | null
          kyarumba_undergrades: number | null
          last_updated: string | null
          parchment_premium: number | null
          parchment_price: number | null
          price_type: string
          robusta: number
          robusta_buying_price: number | null
          robusta_faq_local: number
          robusta_fm: number | null
          robusta_moisture: number | null
          robusta_outturn: number | null
          rubirizi_drugar_clean: number | null
          rubirizi_ordinary: number | null
          sorted_price: number | null
          station_params: Json | null
          updated_at: string | null
          wugar_local: number
        }
        ComputedFields: never
        Insert: {
          arabica_buying_price?: number | null
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string | null
          drugar_local?: number
          exchange_rate?: number
          ice_arabica?: number
          id?: string
          kyarumba_ordinary?: number | null
          kyarumba_sorted?: number | null
          kyarumba_undergrades?: number | null
          last_updated?: string | null
          parchment_premium?: number | null
          parchment_price?: number | null
          price_type?: string
          robusta?: number
          robusta_buying_price?: number | null
          robusta_faq_local?: number
          robusta_fm?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          rubirizi_drugar_clean?: number | null
          rubirizi_ordinary?: number | null
          sorted_price?: number | null
          station_params?: Json | null
          updated_at?: string | null
          wugar_local?: number
        }
        Update: {
          arabica_buying_price?: number | null
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string | null
          drugar_local?: number
          exchange_rate?: number
          ice_arabica?: number
          id?: string
          kyarumba_ordinary?: number | null
          kyarumba_sorted?: number | null
          kyarumba_undergrades?: number | null
          last_updated?: string | null
          parchment_premium?: number | null
          parchment_price?: number | null
          price_type?: string
          robusta?: number
          robusta_buying_price?: number | null
          robusta_faq_local?: number
          robusta_fm?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          rubirizi_drugar_clean?: number | null
          rubirizi_ordinary?: number | null
          sorted_price?: number | null
          station_params?: Json | null
          updated_at?: string | null
          wugar_local?: number
        }
        Relationships: []
      }
      market_reports: {
        Row: {
          analysis_notes: string | null
          arabica_price: number | null
          created_at: string
          created_by: string
          ice_arabica: number | null
          ice_robusta: number | null
          id: string
          market_trend: string | null
          recommendations: string | null
          report_date: string
          report_type: string
          robusta_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_notes?: string | null
          arabica_price?: number | null
          created_at?: string
          created_by: string
          ice_arabica?: number | null
          ice_robusta?: number | null
          id?: string
          market_trend?: string | null
          recommendations?: string | null
          report_date: string
          report_type?: string
          robusta_price?: number | null
          updated_at?: string
        }
        Update: {
          analysis_notes?: string | null
          arabica_price?: number | null
          created_at?: string
          created_by?: string
          ice_arabica?: number | null
          ice_robusta?: number | null
          id?: string
          market_trend?: string | null
          recommendations?: string | null
          report_date?: string
          report_type?: string
          robusta_price?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          budget: number
          created_at: string
          end_date: string
          id: string
          name: string
          roi_percentage: number | null
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          budget: number
          created_at?: string
          end_date: string
          id?: string
          name: string
          roi_percentage?: number | null
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          budget?: number
          created_at?: string
          end_date?: string
          id?: string
          name?: string
          roi_percentage?: number | null
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      marquee_announcements: {
        Row: {
          created_at: string
          created_by_email: string | null
          created_by_name: string | null
          expires_at: string
          id: string
          is_active: boolean
          message: string
          priority: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          expires_at: string
          id?: string
          is_active?: boolean
          message: string
          priority?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by_email?: string | null
          created_by_name?: string | null
          expires_at?: string
          id?: string
          is_active?: boolean
          message?: string
          priority?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_disbursements: {
        Row: {
          amount: number
          created_at: string
          description: string
          external_request_id: string | null
          id: string
          initiated_by: string
          initiated_by_name: string
          receiver_name: string | null
          receiver_phone: string
          total_amount: number
          updated_at: string
          withdraw_charge: number
          yo_raw_response: string | null
          yo_reference: string | null
          yo_status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description: string
          external_request_id?: string | null
          id?: string
          initiated_by: string
          initiated_by_name: string
          receiver_name?: string | null
          receiver_phone: string
          total_amount: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          external_request_id?: string | null
          id?: string
          initiated_by?: string
          initiated_by_name?: string
          receiver_name?: string | null
          receiver_phone?: string
          total_amount?: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Relationships: []
      }
      meal_plan_events: {
        Row: {
          actor: string
          after_data: Json | null
          before_data: Json | null
          created_at: string
          event_type: string
          id: string
          reason: string | null
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          actor: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          event_type: string
          id?: string
          reason?: string | null
          submission_id: string
        }
        Update: {
          actor?: string
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          event_type?: string
          id?: string
          reason?: string | null
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plan_events_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "provider_submission_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_plan_forms: {
        Row: {
          created_at: string
          created_by: string
          document_number: string
          id: string
          printed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          document_number?: string
          id?: string
          printed_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          document_number?: string
          id?: string
          printed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      meeting_attendance: {
        Row: {
          created_at: string
          id: string
          joined_at: string | null
          left_at: string | null
          prompted_at: string | null
          scheduled_meeting_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          prompted_at?: string | null
          scheduled_meeting_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string | null
          left_at?: string | null
          prompted_at?: string | null
          scheduled_meeting_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_attendance_scheduled_meeting_id_fkey"
            columns: ["scheduled_meeting_id"]
            isOneToOne: false
            referencedRelation: "scheduled_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      message_hidden: {
        Row: {
          created_at: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_hidden_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reports: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          message_id: string
          message_text: string
          reason: string
          reported_user_id: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          message_id: string
          message_text?: string
          reason: string
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          message_id?: string
          message_text?: string
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string | null
          created_at: string
          delivered_at: string | null
          id: string
          metadata: Json | null
          read_at: string | null
          reply_to_id: string | null
          sender_id: string | null
          sender_name: string | null
          sms_notification_sent: boolean | null
          sms_notification_sent_at: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          metadata?: Json | null
          read_at?: string | null
          reply_to_id?: string | null
          sender_id?: string | null
          sender_name?: string | null
          sms_notification_sent?: boolean | null
          sms_notification_sent_at?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          content?: string
          conversation_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          metadata?: Json | null
          read_at?: string | null
          reply_to_id?: string | null
          sender_id?: string | null
          sender_name?: string | null
          sms_notification_sent?: boolean | null
          sms_notification_sent_at?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversation_list_view"
            referencedColumns: ["conversation_id"]
          },
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      metrics: {
        Row: {
          category: string
          change_percentage: number | null
          color: string | null
          created_at: string | null
          date_recorded: string | null
          icon: string | null
          id: string
          label: string | null
          metric_type: string
          month: string | null
          percentage: number | null
          target: number | null
          trend: string | null
          updated_at: string | null
          value_numeric: number | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          change_percentage?: number | null
          color?: string | null
          created_at?: string | null
          date_recorded?: string | null
          icon?: string | null
          id?: string
          label?: string | null
          metric_type: string
          month?: string | null
          percentage?: number | null
          target?: number | null
          trend?: string | null
          updated_at?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Update: {
          category?: string
          change_percentage?: number | null
          color?: string | null
          created_at?: string | null
          date_recorded?: string | null
          icon?: string | null
          id?: string
          label?: string | null
          metric_type?: string
          month?: string | null
          percentage?: number | null
          target?: number | null
          trend?: string | null
          updated_at?: string | null
          value_numeric?: number | null
          value_text?: string | null
        }
        Relationships: []
      }
      milling_cash_transactions: {
        Row: {
          amount_paid: number
          collected_by: string | null
          created_at: string
          created_by: string
          customer_id: string
          customer_name: string
          date: string
          id: string
          new_balance: number
          notes: string | null
          payment_method: string
          previous_balance: number
          remittance_id: string | null
          remitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid: number
          collected_by?: string | null
          created_at?: string
          created_by: string
          customer_id: string
          customer_name: string
          date?: string
          id?: string
          new_balance: number
          notes?: string | null
          payment_method?: string
          previous_balance: number
          remittance_id?: string | null
          remitted_at?: string | null
        }
        Update: {
          amount_paid?: number
          collected_by?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          customer_name?: string
          date?: string
          id?: string
          new_balance?: number
          notes?: string | null
          payment_method?: string
          previous_balance?: number
          remittance_id?: string | null
          remitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "milling_cash_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "milling_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milling_cash_transactions_remittance_id_fkey"
            columns: ["remittance_id"]
            isOneToOne: false
            referencedRelation: "milling_collection_remittances"
            referencedColumns: ["id"]
          },
        ]
      }
      milling_collection_remittances: {
        Row: {
          allocated_amount: number
          allocated_count: number
          amount_paid: number
          channel: string
          collector_name: string
          collector_phone: string
          created_at: string
          expected_amount: number
          id: string
          notes: string | null
          period_end: string
          period_start: string
          reference: string | null
          status: string
          updated_at: string
          yo_reference: string | null
        }
        ComputedFields: never
        Insert: {
          allocated_amount?: number
          allocated_count?: number
          amount_paid?: number
          channel?: string
          collector_name: string
          collector_phone: string
          created_at?: string
          expected_amount?: number
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          reference?: string | null
          status?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Update: {
          allocated_amount?: number
          allocated_count?: number
          amount_paid?: number
          channel?: string
          collector_name?: string
          collector_phone?: string
          created_at?: string
          expected_amount?: number
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          reference?: string | null
          status?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Relationships: []
      }
      milling_customer_accounts: {
        Row: {
          created_at: string
          customer_name: string
          customer_phone: string | null
          id: string
          last_visit: string | null
          notes: string | null
          outstanding_balance: number
          total_charged: number
          total_jobs: number
          total_milled_kg: number
          total_paid: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name: string
          customer_phone?: string | null
          id?: string
          last_visit?: string | null
          notes?: string | null
          outstanding_balance?: number
          total_charged?: number
          total_jobs?: number
          total_milled_kg?: number
          total_paid?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_name?: string
          customer_phone?: string | null
          id?: string
          last_visit?: string | null
          notes?: string | null
          outstanding_balance?: number
          total_charged?: number
          total_jobs?: number
          total_milled_kg?: number
          total_paid?: number
          updated_at?: string
        }
        Relationships: []
      }
      milling_customers: {
        Row: {
          address: string | null
          client_op_id: string | null
          created_at: string
          current_balance: number
          full_name: string
          id: string
          opening_balance: number
          phone: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          client_op_id?: string | null
          created_at?: string
          current_balance?: number
          full_name: string
          id?: string
          opening_balance?: number
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          client_op_id?: string | null
          created_at?: string
          current_balance?: number
          full_name?: string
          id?: string
          opening_balance?: number
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      milling_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string
          date: string
          description: string
          id: string
          notes: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          created_at?: string
          created_by: string
          date?: string
          description: string
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string
          date?: string
          description?: string
          id?: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      milling_jobs: {
        Row: {
          amount_paid: number
          balance: number | null
          client_op_id: string | null
          coffee_type: string
          completed_at: string | null
          created_at: string
          customer_name: string
          customer_phone: string | null
          id: string
          input_weight_kg: number
          job_number: string
          loss_kg: number | null
          milled_by: string | null
          notes: string | null
          output_weight_kg: number | null
          price_per_kg: number
          started_at: string | null
          status: string
          total_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance?: never
          client_op_id?: string | null
          coffee_type?: string
          completed_at?: string | null
          created_at?: string
          customer_name: string
          customer_phone?: string | null
          id?: string
          input_weight_kg: number
          job_number: string
          loss_kg?: never
          milled_by?: string | null
          notes?: string | null
          output_weight_kg?: number | null
          price_per_kg?: number
          started_at?: string | null
          status?: string
          total_cost?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          balance?: never
          client_op_id?: string | null
          coffee_type?: string
          completed_at?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string | null
          id?: string
          input_weight_kg?: number
          job_number?: string
          loss_kg?: never
          milled_by?: string | null
          notes?: string | null
          output_weight_kg?: number | null
          price_per_kg?: number
          started_at?: string | null
          status?: string
          total_cost?: number
          updated_at?: string
        }
        Relationships: []
      }
      milling_momo_transactions: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          customer_id: string
          customer_name: string
          id: string
          initiated_by: string
          metadata: NonNullable<Json>
          phone: string
          reference: string
          status: string
          updated_at: string
          yo_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          created_at?: string
          customer_id: string
          customer_name: string
          id?: string
          initiated_by: string
          metadata?: NonNullable<Json>
          phone: string
          reference: string
          status?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          customer_id?: string
          customer_name?: string
          id?: string
          initiated_by?: string
          metadata?: NonNullable<Json>
          phone?: string
          reference?: string
          status?: string
          updated_at?: string
          yo_reference?: string | null
        }
        Relationships: []
      }
      milling_transactions: {
        Row: {
          amount_paid: number
          balance: number
          client_op_id: string | null
          created_at: string
          created_by: string
          customer_id: string
          customer_name: string
          date: string
          id: string
          kgs_hulled: number
          notes: string | null
          rate_per_kg: number
          total_amount: number
          transaction_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance?: number
          client_op_id?: string | null
          created_at?: string
          created_by: string
          customer_id: string
          customer_name: string
          date?: string
          id?: string
          kgs_hulled: number
          notes?: string | null
          rate_per_kg?: number
          total_amount: number
          transaction_type?: string
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          balance?: number
          client_op_id?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          customer_name?: string
          date?: string
          id?: string
          kgs_hulled?: number
          notes?: string | null
          rate_per_kg?: number
          total_amount?: number
          transaction_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "milling_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "milling_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      mobile_money_transactions: {
        Row: {
          amount: number
          completed_at: string | null
          created_at: string
          currency: string
          deposit_rate: number | null
          id: string
          phone: string
          provider: string
          provider_response: Json | null
          status: string
          transaction_ref: string
          transaction_type: string
          updated_at: string
          user_id: string
          withdrawal_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          deposit_rate?: number | null
          id?: string
          phone: string
          provider?: string
          provider_response?: Json | null
          status?: string
          transaction_ref: string
          transaction_type?: string
          updated_at?: string
          user_id: string
          withdrawal_id?: string | null
        }
        Update: {
          amount?: number
          completed_at?: string | null
          created_at?: string
          currency?: string
          deposit_rate?: number | null
          id?: string
          phone?: string
          provider?: string
          provider_response?: Json | null
          status?: string
          transaction_ref?: string
          transaction_type?: string
          updated_at?: string
          user_id?: string
          withdrawal_id?: string | null
        }
        Relationships: []
      }
      modification_requests: {
        Row: {
          batch_number: string | null
          comments: string | null
          completed_at: string | null
          created_at: string
          id: string
          original_payment_id: string
          quality_assessment_id: string | null
          reason: string
          requested_by: string
          requested_by_department: string
          status: string
          target_department: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number?: string | null
          comments?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          original_payment_id: string
          quality_assessment_id?: string | null
          reason: string
          requested_by: string
          requested_by_department: string
          status?: string
          target_department: string
          updated_at?: string
        }
        Update: {
          batch_number?: string | null
          comments?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          original_payment_id?: string
          quality_assessment_id?: string | null
          reason?: string
          requested_by?: string
          requested_by_department?: string
          status?: string
          target_department?: string
          updated_at?: string
        }
        Relationships: []
      }
      monthly_allowance_log: {
        Row: {
          allowance_type: string
          amount: number
          employee_email: string
          employee_name: string
          id: string
          ledger_reference: string | null
          month_year: string
          processed_at: string | null
          sms_sent: boolean | null
        }
        ComputedFields: never
        Insert: {
          allowance_type: string
          amount: number
          employee_email: string
          employee_name: string
          id?: string
          ledger_reference?: string | null
          month_year: string
          processed_at?: string | null
          sms_sent?: boolean | null
        }
        Update: {
          allowance_type?: string
          amount?: number
          employee_email?: string
          employee_name?: string
          id?: string
          ledger_reference?: string | null
          month_year?: string
          processed_at?: string | null
          sms_sent?: boolean | null
        }
        Relationships: []
      }
      monthly_allowances: {
        Row: {
          allowance_type: string
          amount: number
          created_at: string | null
          employee_email: string
          employee_name: string
          id: string
          is_active: boolean
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          allowance_type: string
          amount?: number
          created_at?: string | null
          employee_email: string
          employee_name: string
          id?: string
          is_active?: boolean
          updated_at?: string | null
        }
        Update: {
          allowance_type?: string
          amount?: number
          created_at?: string | null
          employee_email?: string
          employee_name?: string
          id?: string
          is_active?: boolean
          updated_at?: string | null
        }
        Relationships: []
      }
      monthly_overtime_reviews: {
        Row: {
          adjusted_overtime_minutes: number | null
          adjusted_pay: number | null
          admin_notes: string | null
          calculated_pay: number
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          month: number
          net_overtime_minutes: number
          overtime_rate_per_hour: number
          paid_at: string | null
          payout_destination: string | null
          payout_method: string | null
          payout_reference: string | null
          payout_status: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          total_late_minutes: number
          total_overtime_minutes: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          adjusted_overtime_minutes?: number | null
          adjusted_pay?: number | null
          admin_notes?: string | null
          calculated_pay?: number
          created_at?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          month: number
          net_overtime_minutes?: number
          overtime_rate_per_hour?: number
          paid_at?: string | null
          payout_destination?: string | null
          payout_method?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          total_late_minutes?: number
          total_overtime_minutes?: number
          updated_at?: string
          year: number
        }
        Update: {
          adjusted_overtime_minutes?: number | null
          adjusted_pay?: number | null
          admin_notes?: string | null
          calculated_pay?: number
          created_at?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          month?: number
          net_overtime_minutes?: number
          overtime_rate_per_hour?: number
          paid_at?: string | null
          payout_destination?: string | null
          payout_method?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          total_late_minutes?: number
          total_overtime_minutes?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      network_whitelist: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          ip_address: string
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          ip_address: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          ip_address?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      notification_channel_prefs: {
        Row: {
          channels: string[]
          created_at: string
          enabled: boolean
          template_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          channels?: string[]
          created_at?: string
          enabled?: boolean
          template_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          channels?: string[]
          created_at?: string
          enabled?: boolean
          template_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          priority: string
          read_at: string | null
          target_department: string | null
          target_role: string | null
          target_user_id: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          priority?: string
          read_at?: string | null
          target_department?: string | null
          target_role?: string | null
          target_user_id?: string | null
          title: string
          type?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          priority?: string
          read_at?: string | null
          target_department?: string | null
          target_role?: string | null
          target_user_id?: string | null
          title?: string
          type?: string
        }
        Relationships: []
      }
      overdraft_accounts: {
        Row: {
          activation_fee: number
          activation_fee_paid: boolean
          application_id: string | null
          approved_at: string | null
          approved_by: string | null
          approved_limit: number
          auto_managed: boolean
          charges_paused: boolean
          charges_paused_at: string | null
          charges_paused_by: string | null
          charges_paused_reason: string | null
          closed_at: string | null
          created_at: string
          employee_email: string
          employee_name: string | null
          first_negative_at: string | null
          frozen: boolean
          id: string
          interest_rate_bps: number
          last_interest_at: string | null
          last_used_at: string | null
          outstanding_balance: number
          status: string
          total_drawn: number
          total_interest: number
          total_recovered: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activation_fee?: number
          activation_fee_paid?: boolean
          application_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_limit?: number
          auto_managed?: boolean
          charges_paused?: boolean
          charges_paused_at?: string | null
          charges_paused_by?: string | null
          charges_paused_reason?: string | null
          closed_at?: string | null
          created_at?: string
          employee_email: string
          employee_name?: string | null
          first_negative_at?: string | null
          frozen?: boolean
          id?: string
          interest_rate_bps?: number
          last_interest_at?: string | null
          last_used_at?: string | null
          outstanding_balance?: number
          status?: string
          total_drawn?: number
          total_interest?: number
          total_recovered?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          activation_fee?: number
          activation_fee_paid?: boolean
          application_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          approved_limit?: number
          auto_managed?: boolean
          charges_paused?: boolean
          charges_paused_at?: string | null
          charges_paused_by?: string | null
          charges_paused_reason?: string | null
          closed_at?: string | null
          created_at?: string
          employee_email?: string
          employee_name?: string | null
          first_negative_at?: string | null
          frozen?: boolean
          id?: string
          interest_rate_bps?: number
          last_interest_at?: string | null
          last_used_at?: string | null
          outstanding_balance?: number
          status?: string
          total_drawn?: number
          total_interest?: number
          total_recovered?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "overdraft_accounts_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "overdraft_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      overdraft_applications: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_limit: number | null
          calculated_limit: number
          created_at: string
          employee_email: string
          employee_name: string | null
          factors: Json | null
          id: string
          reason: string | null
          rejection_reason: string | null
          requested_amount: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_limit?: number | null
          calculated_limit?: number
          created_at?: string
          employee_email: string
          employee_name?: string | null
          factors?: Json | null
          id?: string
          reason?: string | null
          rejection_reason?: string | null
          requested_amount?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_limit?: number | null
          calculated_limit?: number
          created_at?: string
          employee_email?: string
          employee_name?: string | null
          factors?: Json | null
          id?: string
          reason?: string | null
          rejection_reason?: string | null
          requested_amount?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      overdraft_eligibility: {
        Row: {
          computed_at: string
          computed_limit: number
          created_at: string
          employee_email: string
          employee_name: string | null
          factors: NonNullable<Json>
          id: string
          notified_at: string | null
          notified_limit: number | null
          period: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          computed_at?: string
          computed_limit?: number
          created_at?: string
          employee_email: string
          employee_name?: string | null
          factors?: NonNullable<Json>
          id?: string
          notified_at?: string | null
          notified_limit?: number | null
          period: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          computed_at?: string
          computed_limit?: number
          created_at?: string
          employee_email?: string
          employee_name?: string | null
          factors?: NonNullable<Json>
          id?: string
          notified_at?: string | null
          notified_limit?: number | null
          period?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      overdraft_transactions: {
        Row: {
          account_id: string
          amount: number
          balance_after: number
          created_at: string
          id: string
          ledger_entry_id: string | null
          metadata: Json | null
          reference: string | null
          transaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          balance_after: number
          created_at?: string
          id?: string
          ledger_entry_id?: string | null
          metadata?: Json | null
          reference?: string | null
          transaction_type: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          balance_after?: number
          created_at?: string
          id?: string
          ledger_entry_id?: string | null
          metadata?: Json | null
          reference?: string | null
          transaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "overdraft_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "overdraft_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      overtime_awards: {
        Row: {
          claimed_at: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          department: string
          employee_email: string
          employee_id: string
          employee_name: string
          hours: number
          id: string
          minutes: number
          notes: string | null
          reference_number: string | null
          status: string
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          department: string
          employee_email: string
          employee_id: string
          employee_name: string
          hours?: number
          id?: string
          minutes?: number
          notes?: string | null
          reference_number?: string | null
          status?: string
          total_amount: number
        }
        Update: {
          claimed_at?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          department?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          hours?: number
          id?: string
          minutes?: number
          notes?: string | null
          reference_number?: string | null
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "overtime_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overtime_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overtime_awards_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      partial_payment_installments: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_by_email: string | null
          paid_by_name: string | null
          partial_payment_id: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          id?: string
          method: string
          notes?: string | null
          paid_by_email?: string | null
          paid_by_name?: string | null
          partial_payment_id: string
          reference?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_by_email?: string | null
          paid_by_name?: string | null
          partial_payment_id?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partial_payment_installments_partial_payment_id_fkey"
            columns: ["partial_payment_id"]
            isOneToOne: false
            referencedRelation: "partial_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      partial_payments: {
        Row: {
          approved_by_email: string | null
          approved_by_name: string | null
          balance: number | null
          created_at: string
          id: string
          paid_amount: number
          payee_email: string | null
          payee_name: string | null
          payee_phone: string | null
          source_id: string
          source_type: string
          status: string
          title: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by_email?: string | null
          approved_by_name?: string | null
          balance?: never
          created_at?: string
          id?: string
          paid_amount?: number
          payee_email?: string | null
          payee_name?: string | null
          payee_phone?: string | null
          source_id: string
          source_type: string
          status?: string
          title: string
          total_amount: number
          updated_at?: string
        }
        Update: {
          approved_by_email?: string | null
          approved_by_name?: string | null
          balance?: never
          created_at?: string
          id?: string
          paid_amount?: number
          payee_email?: string | null
          payee_name?: string | null
          payee_phone?: string | null
          source_id?: string
          source_type?: string
          status?: string
          title?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
      password_reset_requests: {
        Row: {
          auth_user_id: string
          code_attempts: number
          code_expires_at: string | null
          code_hash: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_by_user_id: string | null
          decision_reason: string | null
          email: string
          employee_id: string
          employee_name: string | null
          id: string
          requested_at: string | null
          sealed_password: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_user_id?: string | null
          decision_reason?: string | null
          email: string
          employee_id: string
          employee_name?: string | null
          id?: string
          requested_at?: string | null
          sealed_password?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_user_id?: string | null
          decision_reason?: string | null
          email?: string
          employee_id?: string
          employee_name?: string | null
          id?: string
          requested_at?: string | null
          sealed_password?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      patricia_salary_instalments: {
        Row: {
          amount: number
          created_at: string
          employee_id: string
          id: string
          instalment_number: number
          notes: string
          paid_on: string
          payment_reference: string
          recorded_by: string
          recorded_by_name: string
          salary_month: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          employee_id?: string
          id?: string
          instalment_number: number
          notes?: string
          paid_on: string
          payment_reference: string
          recorded_by: string
          recorded_by_name: string
          salary_month: string
          submission_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          employee_id?: string
          id?: string
          instalment_number?: number
          notes?: string
          paid_on?: string
          payment_reference?: string
          recorded_by?: string
          recorded_by_name?: string
          salary_month?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "patricia_salary_instalments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patricia_salary_instalments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patricia_salary_instalments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      patricia_salary_waivers: {
        Row: {
          amount: number
          approved_by: string
          created_at: string
          employee_id: string
          id: string
          reason: string
          salary_month: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_by: string
          created_at?: string
          employee_id?: string
          id?: string
          reason: string
          salary_month: string
        }
        Update: {
          amount?: number
          approved_by?: string
          created_at?: string
          employee_id?: string
          id?: string
          reason?: string
          salary_month?: string
        }
        Relationships: []
      }
      payment_receipt_prints: {
        Row: {
          batch_number: string | null
          created_at: string
          last_printed_at: string
          payment_id: string
          print_count: number
          printed_by_email: string | null
          receipt_no: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number?: string | null
          created_at?: string
          last_printed_at?: string
          payment_id: string
          print_count?: number
          printed_by_email?: string | null
          receipt_no?: string | null
          updated_at?: string
        }
        Update: {
          batch_number?: string | null
          created_at?: string
          last_printed_at?: string
          payment_id?: string
          print_count?: number
          printed_by_email?: string | null
          receipt_no?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      payment_receipts: {
        Row: {
          created_at: string | null
          id: string
          lot_id: string
          notes: string | null
          receipt_name: string
          receipt_type: string | null
          receipt_url: string
          updated_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          lot_id: string
          notes?: string | null
          receipt_name: string
          receipt_type?: string | null
          receipt_url: string
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          lot_id?: string
          notes?: string | null
          receipt_name?: string
          receipt_type?: string | null
          receipt_url?: string
          updated_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_receipts_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_receipts_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_by_email: string | null
          created_at: string
          created_by: string | null
          created_by_email: string | null
          disbursed_at: string | null
          employee_count: number
          id: string
          month: string
          notes: string | null
          preview: Json | null
          status: string
          total_gross: number
          total_net: number
          total_nssf_employee: number
          total_nssf_employer: number
          total_paye: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          disbursed_at?: string | null
          employee_count?: number
          id?: string
          month: string
          notes?: string | null
          preview?: Json | null
          status?: string
          total_gross?: number
          total_net?: number
          total_nssf_employee?: number
          total_nssf_employer?: number
          total_paye?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          disbursed_at?: string | null
          employee_count?: number
          id?: string
          month?: string
          notes?: string | null
          preview?: Json | null
          status?: string
          total_gross?: number
          total_net?: number
          total_nssf_employee?: number
          total_nssf_employer?: number
          total_paye?: number
          updated_at?: string
        }
        Relationships: []
      }
      payslip_access_records: {
        Row: {
          created_at: string
          employee_email: string
          id: string
          label: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_email: string
          id?: string
          label: string
          storage_path: string
        }
        Update: {
          created_at?: string
          employee_email?: string
          id?: string
          label?: string
          storage_path?: string
        }
        Relationships: []
      }
      pending_supplier_requests: {
        Row: {
          coffee_record_id: string | null
          confirmed_supplier_id: string | null
          created_at: string
          delivery_label: string | null
          id: string
          opening_balance: number
          origin: string
          phone: string | null
          proposed_by: string
          proposed_by_name: string | null
          proposed_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coffee_record_id?: string | null
          confirmed_supplier_id?: string | null
          created_at?: string
          delivery_label?: string | null
          id?: string
          opening_balance?: number
          origin: string
          phone?: string | null
          proposed_by: string
          proposed_by_name?: string | null
          proposed_name: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          coffee_record_id?: string | null
          confirmed_supplier_id?: string | null
          created_at?: string
          delivery_label?: string | null
          id?: string
          opening_balance?: number
          origin?: string
          phone?: string | null
          proposed_by?: string
          proposed_by_name?: string | null
          proposed_name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_supplier_requests_coffee_record_id_fkey"
            columns: ["coffee_record_id"]
            isOneToOne: false
            referencedRelation: "coffee_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_supplier_requests_confirmed_supplier_id_fkey"
            columns: ["confirmed_supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_supplier_requests_confirmed_supplier_id_fkey"
            columns: ["confirmed_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      per_diem_awards: {
        Row: {
          amount: number
          awarded_at: string
          awarded_by: string
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          awarded_at?: string
          awarded_by: string
          created_at?: string
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          awarded_at?: string
          awarded_by?: string
          created_at?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      per_diem_requests: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          award_id: string | null
          created_at: string
          created_by: string
          document_number: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id: string
          printed_at: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          award_id?: string | null
          created_at?: string
          created_by?: string
          document_number?: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id?: string
          printed_at?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          award_id?: string | null
          created_at?: string
          created_by?: string
          document_number?: string
          employee_email?: string
          employee_id?: string
          employee_name?: string
          form_data?: NonNullable<Json>
          id?: string
          printed_at?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      performance_data: {
        Row: {
          category: string
          change_percentage: string | null
          created_at: string
          id: string
          month: string | null
          percentage: number
          target: number
          trend: string
          value: number
        }
        ComputedFields: never
        Insert: {
          category: string
          change_percentage?: string | null
          created_at?: string
          id?: string
          month?: string | null
          percentage: number
          target: number
          trend: string
          value: number
        }
        Update: {
          category?: string
          change_percentage?: string | null
          created_at?: string
          id?: string
          month?: string | null
          percentage?: number
          target?: number
          trend?: string
          value?: number
        }
        Relationships: []
      }
      phone_approval_prompts: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          opened_at: string | null
          ref: string
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          opened_at?: string | null
          ref: string
          title?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          opened_at?: string | null
          ref?: string
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      phone_kept_reports: {
        Row: {
          device_id: string
          device_name: string | null
          items: NonNullable<Json>
          needs_person: number
          oldest_at: string | null
          reported_at: string
          staff_email: string
          staff_name: string | null
          user_id: string
          waiting: number
        }
        ComputedFields: never
        Insert: {
          device_id: string
          device_name?: string | null
          items?: NonNullable<Json>
          needs_person?: number
          oldest_at?: string | null
          reported_at?: string
          staff_email: string
          staff_name?: string | null
          user_id?: string
          waiting?: number
        }
        Update: {
          device_id?: string
          device_name?: string | null
          items?: NonNullable<Json>
          needs_person?: number
          oldest_at?: string | null
          reported_at?: string
          staff_email?: string
          staff_name?: string | null
          user_id?: string
          waiting?: number
        }
        Relationships: []
      }
      price_approval_requests: {
        Row: {
          arabica_buying_price: number
          arabica_fm: number | null
          arabica_moisture: number | null
          arabica_outturn: number | null
          created_at: string
          drugar_local: number | null
          exchange_rate: number | null
          ice_arabica: number | null
          id: string
          is_correction: boolean | null
          kyarumba_ordinary: number | null
          kyarumba_sorted: number | null
          kyarumba_undergrades: number | null
          notify_claimed_at: string | null
          notify_summary: Json | null
          notify_suppliers: boolean | null
          parchment_premium: number | null
          parchment_price: number | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_by_email: string | null
          robusta: number | null
          robusta_buying_price: number
          robusta_faq_local: number | null
          robusta_fm: number | null
          robusta_moisture: number | null
          robusta_outturn: number | null
          rubirizi_drugar_clean: number | null
          rubirizi_ordinary: number | null
          sorted_price: number | null
          station_params: Json | null
          status: string
          submitted_at: string
          submitted_by: string
          submitted_by_email: string
          suggested_arabica_price: number | null
          suggested_robusta_price: number | null
          target_date: string | null
          updated_at: string
          wugar_local: number | null
        }
        ComputedFields: never
        Insert: {
          arabica_buying_price: number
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string
          drugar_local?: number | null
          exchange_rate?: number | null
          ice_arabica?: number | null
          id?: string
          is_correction?: boolean | null
          kyarumba_ordinary?: number | null
          kyarumba_sorted?: number | null
          kyarumba_undergrades?: number | null
          notify_claimed_at?: string | null
          notify_summary?: Json | null
          notify_suppliers?: boolean | null
          parchment_premium?: number | null
          parchment_price?: number | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_email?: string | null
          robusta?: number | null
          robusta_buying_price: number
          robusta_faq_local?: number | null
          robusta_fm?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          rubirizi_drugar_clean?: number | null
          rubirizi_ordinary?: number | null
          sorted_price?: number | null
          station_params?: Json | null
          status?: string
          submitted_at?: string
          submitted_by: string
          submitted_by_email: string
          suggested_arabica_price?: number | null
          suggested_robusta_price?: number | null
          target_date?: string | null
          updated_at?: string
          wugar_local?: number | null
        }
        Update: {
          arabica_buying_price?: number
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string
          drugar_local?: number | null
          exchange_rate?: number | null
          ice_arabica?: number | null
          id?: string
          is_correction?: boolean | null
          kyarumba_ordinary?: number | null
          kyarumba_sorted?: number | null
          kyarumba_undergrades?: number | null
          notify_claimed_at?: string | null
          notify_summary?: Json | null
          notify_suppliers?: boolean | null
          parchment_premium?: number | null
          parchment_price?: number | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_email?: string | null
          robusta?: number | null
          robusta_buying_price?: number
          robusta_faq_local?: number | null
          robusta_fm?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          rubirizi_drugar_clean?: number | null
          rubirizi_ordinary?: number | null
          sorted_price?: number | null
          station_params?: Json | null
          status?: string
          submitted_at?: string
          submitted_by?: string
          submitted_by_email?: string
          suggested_arabica_price?: number | null
          suggested_robusta_price?: number | null
          target_date?: string | null
          updated_at?: string
          wugar_local?: number | null
        }
        Relationships: []
      }
      price_calculation_history: {
        Row: {
          calculated_at: string
          calculated_by: string
          coffee_type: string
          created_at: string
          gpcf_price: number
          ice_price: number
          id: string
          market_price: number
          multiplier: number
        }
        ComputedFields: never
        Insert: {
          calculated_at?: string
          calculated_by: string
          coffee_type: string
          created_at?: string
          gpcf_price: number
          ice_price: number
          id?: string
          market_price: number
          multiplier: number
        }
        Update: {
          calculated_at?: string
          calculated_by?: string
          coffee_type?: string
          created_at?: string
          gpcf_price?: number
          ice_price?: number
          id?: string
          market_price?: number
          multiplier?: number
        }
        Relationships: []
      }
      price_data: {
        Row: {
          created_at: string
          currency: string
          id: string
          market_source: string | null
          price_type: string
          price_value: number
          recorded_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          market_source?: string | null
          price_type: string
          price_value: number
          recorded_at?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          market_source?: string | null
          price_type?: string
          price_value?: number
          recorded_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      price_forecasts: {
        Row: {
          coffee_type: string
          confidence_level: number
          created_at: string
          forecast_date: string
          id: string
          model_used: string
          predicted_price: number
        }
        ComputedFields: never
        Insert: {
          coffee_type: string
          confidence_level: number
          created_at?: string
          forecast_date: string
          id?: string
          model_used: string
          predicted_price: number
        }
        Update: {
          coffee_type?: string
          confidence_level?: number
          created_at?: string
          forecast_date?: string
          id?: string
          model_used?: string
          predicted_price?: number
        }
        Relationships: []
      }
      price_history: {
        Row: {
          arabica_buying_price: number | null
          arabica_fm: number | null
          arabica_moisture: number | null
          arabica_outturn: number | null
          created_at: string | null
          drugar_local: number | null
          exchange_rate: number | null
          ice_arabica: number | null
          id: string
          price_date: string
          recorded_by: string | null
          robusta_buying_price: number | null
          robusta_faq_local: number | null
          robusta_fm: number | null
          robusta_international: number | null
          robusta_moisture: number | null
          robusta_outturn: number | null
          sorted_price: number | null
          wugar_local: number | null
        }
        ComputedFields: never
        Insert: {
          arabica_buying_price?: number | null
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string | null
          drugar_local?: number | null
          exchange_rate?: number | null
          ice_arabica?: number | null
          id?: string
          price_date?: string
          recorded_by?: string | null
          robusta_buying_price?: number | null
          robusta_faq_local?: number | null
          robusta_fm?: number | null
          robusta_international?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          sorted_price?: number | null
          wugar_local?: number | null
        }
        Update: {
          arabica_buying_price?: number | null
          arabica_fm?: number | null
          arabica_moisture?: number | null
          arabica_outturn?: number | null
          created_at?: string | null
          drugar_local?: number | null
          exchange_rate?: number | null
          ice_arabica?: number | null
          id?: string
          price_date?: string
          recorded_by?: string | null
          robusta_buying_price?: number | null
          robusta_faq_local?: number | null
          robusta_fm?: number | null
          robusta_international?: number | null
          robusta_moisture?: number | null
          robusta_outturn?: number | null
          sorted_price?: number | null
          wugar_local?: number | null
        }
        Relationships: []
      }
      print_jobs: {
        Row: {
          content: string
          copies: number
          created_at: string
          doc_type: string
          expires_at: string
          format: string
          id: string
          printed_at: string | null
          sent_at: string | null
          sent_by_email: string | null
          sent_by_name: string | null
          sent_by_user_id: string | null
          source_job_id: string | null
          status: string
          title: string
          updated_at: string
          user_email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          copies?: number
          created_at?: string
          doc_type?: string
          expires_at?: string
          format?: string
          id?: string
          printed_at?: string | null
          sent_at?: string | null
          sent_by_email?: string | null
          sent_by_name?: string | null
          sent_by_user_id?: string | null
          source_job_id?: string | null
          status?: string
          title: string
          updated_at?: string
          user_email?: string | null
          user_id: string
        }
        Update: {
          content?: string
          copies?: number
          created_at?: string
          doc_type?: string
          expires_at?: string
          format?: string
          id?: string
          printed_at?: string | null
          sent_at?: string | null
          sent_by_email?: string | null
          sent_by_name?: string | null
          sent_by_user_id?: string | null
          source_job_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      procurement_daily_reports: {
        Row: {
          actions_taken: string | null
          average_price: number
          created_at: string
          deliveries_expected: string | null
          emailed_at: string | null
          id: string
          issues: string | null
          kilograms_purchased: number
          market_notes: string | null
          observations: string
          plan_next_day: string | null
          report_date: string
          submitted_by_email: string
          submitted_by_name: string | null
          suppliers_visited: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions_taken?: string | null
          average_price?: number
          created_at?: string
          deliveries_expected?: string | null
          emailed_at?: string | null
          id?: string
          issues?: string | null
          kilograms_purchased?: number
          market_notes?: string | null
          observations: string
          plan_next_day?: string | null
          report_date?: string
          submitted_by_email: string
          submitted_by_name?: string | null
          suppliers_visited?: number
          updated_at?: string
        }
        Update: {
          actions_taken?: string | null
          average_price?: number
          created_at?: string
          deliveries_expected?: string | null
          emailed_at?: string | null
          id?: string
          issues?: string | null
          kilograms_purchased?: number
          market_notes?: string | null
          observations?: string
          plan_next_day?: string | null
          report_date?: string
          submitted_by_email?: string
          submitted_by_name?: string | null
          suppliers_visited?: number
          updated_at?: string
        }
        Relationships: []
      }
      procurement_reviews: {
        Row: {
          admin_notified_at: string | null
          amount: number | null
          created_at: string
          decision: string
          edited_amount: number | null
          id: string
          notes: string | null
          notified_at: string | null
          original_amount: number | null
          recommended_admin_email: string | null
          recommended_admin_name: string | null
          record_id: string
          request_title: string | null
          requested_by: string | null
          return_count: number
          return_notified_at: string | null
          return_reason: string | null
          returned_at: string | null
          returned_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_table: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notified_at?: string | null
          amount?: number | null
          created_at?: string
          decision?: string
          edited_amount?: number | null
          id?: string
          notes?: string | null
          notified_at?: string | null
          original_amount?: number | null
          recommended_admin_email?: string | null
          recommended_admin_name?: string | null
          record_id: string
          request_title?: string | null
          requested_by?: string | null
          return_count?: number
          return_notified_at?: string | null
          return_reason?: string | null
          returned_at?: string | null
          returned_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_table: string
          updated_at?: string
        }
        Update: {
          admin_notified_at?: string | null
          amount?: number | null
          created_at?: string
          decision?: string
          edited_amount?: number | null
          id?: string
          notes?: string | null
          notified_at?: string | null
          original_amount?: number | null
          recommended_admin_email?: string | null
          recommended_admin_name?: string | null
          record_id?: string
          request_title?: string | null
          requested_by?: string | null
          return_count?: number
          return_notified_at?: string | null
          return_reason?: string | null
          returned_at?: string | null
          returned_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_table?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          avatar_url: string | null
          created_at: string
          emergency_contact: string | null
          id: string
          name: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          avatar_url?: string | null
          created_at?: string
          emergency_contact?: string | null
          id?: string
          name?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          created_at?: string
          emergency_contact?: string | null
          id?: string
          name?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      provider_submission_requests: {
        Row: {
          admin_approved_amount: number | null
          admin_approved_by_name: string | null
          admin_approved_charge: number | null
          amount: number
          attachment_url: string | null
          auto_approval_day: string | null
          auto_approval_note: string | null
          created_at: string
          description: string
          email: string | null
          finance_released_by_name: string | null
          id: string
          invoice_number: string | null
          meal_correction_pending: boolean
          meal_revision: number
          national_id: string | null
          paper_document_number: string | null
          payout_message: string | null
          payout_record_id: string | null
          payout_status: string | null
          phone: string
          provider_name: string
          rejection_reason: string | null
          request_type: string
          requested_payment_method: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_by_name: string | null
          service_provider_id: string | null
          status: string
          submitted_by: string | null
          submitter_ip: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_approved_amount?: number | null
          admin_approved_by_name?: string | null
          admin_approved_charge?: number | null
          amount: number
          attachment_url?: string | null
          auto_approval_day?: string | null
          auto_approval_note?: string | null
          created_at?: string
          description: string
          email?: string | null
          finance_released_by_name?: string | null
          id?: string
          invoice_number?: string | null
          meal_correction_pending?: boolean
          meal_revision?: number
          national_id?: string | null
          paper_document_number?: string | null
          payout_message?: string | null
          payout_record_id?: string | null
          payout_status?: string | null
          phone: string
          provider_name: string
          rejection_reason?: string | null
          request_type: string
          requested_payment_method?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_name?: string | null
          service_provider_id?: string | null
          status?: string
          submitted_by?: string | null
          submitter_ip?: string | null
          updated_at?: string
        }
        Update: {
          admin_approved_amount?: number | null
          admin_approved_by_name?: string | null
          admin_approved_charge?: number | null
          amount?: number
          attachment_url?: string | null
          auto_approval_day?: string | null
          auto_approval_note?: string | null
          created_at?: string
          description?: string
          email?: string | null
          finance_released_by_name?: string | null
          id?: string
          invoice_number?: string | null
          meal_correction_pending?: boolean
          meal_revision?: number
          national_id?: string | null
          paper_document_number?: string | null
          payout_message?: string | null
          payout_record_id?: string | null
          payout_status?: string | null
          phone?: string
          provider_name?: string
          rejection_reason?: string | null
          request_type?: string
          requested_payment_method?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_name?: string | null
          service_provider_id?: string | null
          status?: string
          submitted_by?: string | null
          submitter_ip?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_submission_requests_paper_document_number_fkey"
            columns: ["paper_document_number"]
            isOneToOne: false
            referencedRelation: "meal_plan_forms"
            referencedColumns: ["document_number"]
          },
          {
            foreignKeyName: "provider_submission_requests_service_provider_id_fkey"
            columns: ["service_provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      public_holidays: {
        Row: {
          bg_gradient_from: string
          bg_gradient_to: string
          created_at: string
          created_by: string | null
          emoji: string
          gradient_from: string
          gradient_to: string
          greeting_message: string
          greeting_title: string
          holiday_date: string
          id: string
          is_active: boolean
          is_recurring: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bg_gradient_from?: string
          bg_gradient_to?: string
          created_at?: string
          created_by?: string | null
          emoji?: string
          gradient_from?: string
          gradient_to?: string
          greeting_message: string
          greeting_title: string
          holiday_date: string
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          bg_gradient_from?: string
          bg_gradient_to?: string
          created_at?: string
          created_by?: string | null
          emoji?: string
          gradient_from?: string
          gradient_to?: string
          greeting_message?: string
          greeting_title?: string
          holiday_date?: string
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_orders: {
        Row: {
          coffee_type: string
          created_at: string
          delivery_date: string
          id: string
          notes: string | null
          order_date: string
          quantity: number
          received: number | null
          status: string
          supplier_id: string | null
          supplier_name: string
          total_amount: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          coffee_type: string
          created_at?: string
          delivery_date: string
          id?: string
          notes?: string | null
          order_date?: string
          quantity: number
          received?: number | null
          status?: string
          supplier_id?: string | null
          supplier_name: string
          total_amount: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          coffee_type?: string
          created_at?: string
          delivery_date?: string
          id?: string
          notes?: string | null
          order_date?: string
          quantity?: number
          received?: number | null
          status?: string
          supplier_id?: string | null
          supplier_name?: string
          total_amount?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_access_otps: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          employee_id: string
          expires_at: string
          id: string
          purpose: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          employee_id: string
          expires_at: string
          id?: string
          purpose: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          employee_id?: string
          expires_at?: string
          id?: string
          purpose?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_access_otps_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_access_otps_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_access_otps_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_access_pins: {
        Row: {
          created_at: string
          employee_id: string
          failed_attempts: number
          locked_until: string | null
          pin_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          failed_attempts?: number
          locked_until?: string | null
          pin_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          failed_attempts?: number
          locked_until?: string | null
          pin_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_access_pins_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_access_pins_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_access_pins_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_trusted_devices: {
        Row: {
          created_at: string
          device_label: string | null
          device_token_hash: string
          employee_id: string
          id: string
          last_used_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_label?: string | null
          device_token_hash: string
          employee_id: string
          id?: string
          last_used_at?: string
        }
        Update: {
          created_at?: string
          device_label?: string | null
          device_token_hash?: string
          employee_id?: string
          id?: string
          last_used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_trusted_devices_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_trusted_devices_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qr_trusted_devices_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_analysis_files: {
        Row: {
          analysis_date: string
          analysis_form_id: string | null
          coffee_type: string | null
          created_at: string
          file_name: string
          file_path: string
          file_type: string | null
          form_number: string | null
          id: string
          notes: string | null
          source_type: string
          supplier_id: string | null
          supplier_name: string
          updated_at: string
          uploaded_by: string
          uploaded_by_email: string | null
          verification_code: string | null
        }
        ComputedFields: never
        Insert: {
          analysis_date?: string
          analysis_form_id?: string | null
          coffee_type?: string | null
          created_at?: string
          file_name: string
          file_path: string
          file_type?: string | null
          form_number?: string | null
          id?: string
          notes?: string | null
          source_type?: string
          supplier_id?: string | null
          supplier_name: string
          updated_at?: string
          uploaded_by?: string
          uploaded_by_email?: string | null
          verification_code?: string | null
        }
        Update: {
          analysis_date?: string
          analysis_form_id?: string | null
          coffee_type?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          file_type?: string | null
          form_number?: string | null
          id?: string
          notes?: string | null
          source_type?: string
          supplier_id?: string | null
          supplier_name?: string
          updated_at?: string
          uploaded_by?: string
          uploaded_by_email?: string | null
          verification_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quality_analysis_files_analysis_form_id_fkey"
            columns: ["analysis_form_id"]
            isOneToOne: false
            referencedRelation: "quality_analysis_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_analysis_forms: {
        Row: {
          analysed_by: string | null
          analysis_date: string
          coffee_type: string | null
          comments: string | null
          created_at: string
          created_by: string | null
          created_by_email: string | null
          form_number: string
          id: string
          params: NonNullable<Json>
          source_type: string
          status: string
          supplier_id: string | null
          supplier_name: string
          updated_at: string
          verification_code: string
        }
        ComputedFields: never
        Insert: {
          analysed_by?: string | null
          analysis_date?: string
          coffee_type?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          form_number: string
          id?: string
          params?: NonNullable<Json>
          source_type?: string
          status?: string
          supplier_id?: string | null
          supplier_name: string
          updated_at?: string
          verification_code: string
        }
        Update: {
          analysed_by?: string | null
          analysis_date?: string
          coffee_type?: string | null
          comments?: string | null
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          form_number?: string
          id?: string
          params?: NonNullable<Json>
          source_type?: string
          status?: string
          supplier_id?: string | null
          supplier_name?: string
          updated_at?: string
          verification_code?: string
        }
        Relationships: []
      }
      quality_analysis_postings: {
        Row: {
          analysis_date: string | null
          batch_number: string | null
          created_at: string
          filename: string
          form_number: string | null
          id: string
          lab_extracted_at: string | null
          lab_results: Json | null
          link_method: string | null
          linked_at: string | null
          linked_by: string | null
          linked_delivery_id: string | null
          linked_sampling_order_id: string | null
          mime_type: string
          received_at: string
          recognition_reason: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sampling_order_number: string | null
          sender_email: string | null
          sender_name: string | null
          source_key: string
          status: string
          storage_path: string
          subject: string
          supplier_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysis_date?: string | null
          batch_number?: string | null
          created_at?: string
          filename: string
          form_number?: string | null
          id?: string
          lab_extracted_at?: string | null
          lab_results?: Json | null
          link_method?: string | null
          linked_at?: string | null
          linked_by?: string | null
          linked_delivery_id?: string | null
          linked_sampling_order_id?: string | null
          mime_type: string
          received_at: string
          recognition_reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sampling_order_number?: string | null
          sender_email?: string | null
          sender_name?: string | null
          source_key: string
          status?: string
          storage_path: string
          subject: string
          supplier_name?: string | null
          updated_at?: string
        }
        Update: {
          analysis_date?: string | null
          batch_number?: string | null
          created_at?: string
          filename?: string
          form_number?: string | null
          id?: string
          lab_extracted_at?: string | null
          lab_results?: Json | null
          link_method?: string | null
          linked_at?: string | null
          linked_by?: string | null
          linked_delivery_id?: string | null
          linked_sampling_order_id?: string | null
          mime_type?: string
          received_at?: string
          recognition_reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sampling_order_number?: string | null
          sender_email?: string | null
          sender_name?: string | null
          source_key?: string
          status?: string
          storage_path?: string
          subject?: string
          supplier_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quality_analysis_postings_linked_delivery_id_fkey"
            columns: ["linked_delivery_id"]
            isOneToOne: false
            referencedRelation: "coffee_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_analysis_postings_linked_sampling_order_id_fkey"
            columns: ["linked_sampling_order_id"]
            isOneToOne: false
            referencedRelation: "quality_sampling_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_assessments: {
        Row: {
          admin_discretion_at: string | null
          admin_discretion_buy: boolean | null
          admin_discretion_by: string | null
          admin_discretion_notes: string | null
          admin_discretion_price: number | null
          analysis_file_id: string | null
          assessed_by: string
          assessment_ref: string | null
          batch_number: string
          below12: number | null
          calculator_captured_at: string | null
          calculator_inputs: Json | null
          calculator_note: string | null
          calculator_price: number | null
          calculator_ref_price: number | null
          clean_d14: number | null
          client_op_id: string | null
          comments: string | null
          created_at: string
          date_assessed: string
          final_price: number | null
          fm: number | null
          form_number: string | null
          grn_printed: boolean | null
          grn_printed_at: string | null
          grn_printed_by: string | null
          group1_defects: number | null
          group2_defects: number | null
          husks: number | null
          id: string
          moisture: number
          outturn: number | null
          outturn_price: number | null
          permanently_rejected: boolean
          permanently_rejected_at: string | null
          permanently_rejected_by: string | null
          permanently_rejected_notes: string | null
          physical_assessment_by: string | null
          pods: number | null
          qm_action: string | null
          qm_notes: string | null
          qm_original_price: number | null
          qm_reviewed_at: string | null
          qm_reviewed_by: string | null
          quality_note: string | null
          reject_final: boolean | null
          reject_outturn_price: boolean | null
          sampling_order_id: string | null
          sampling_order_number: string | null
          status: string
          stones: number | null
          store_record_id: string | null
          suggested_price: number
          system_assessment_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_discretion_at?: string | null
          admin_discretion_buy?: boolean | null
          admin_discretion_by?: string | null
          admin_discretion_notes?: string | null
          admin_discretion_price?: number | null
          analysis_file_id?: string | null
          assessed_by: string
          assessment_ref?: string | null
          batch_number: string
          below12?: number | null
          calculator_captured_at?: string | null
          calculator_inputs?: Json | null
          calculator_note?: string | null
          calculator_price?: number | null
          calculator_ref_price?: number | null
          clean_d14?: number | null
          client_op_id?: string | null
          comments?: string | null
          created_at?: string
          date_assessed?: string
          final_price?: number | null
          fm?: number | null
          form_number?: string | null
          grn_printed?: boolean | null
          grn_printed_at?: string | null
          grn_printed_by?: string | null
          group1_defects?: number | null
          group2_defects?: number | null
          husks?: number | null
          id?: string
          moisture: number
          outturn?: number | null
          outturn_price?: number | null
          permanently_rejected?: boolean
          permanently_rejected_at?: string | null
          permanently_rejected_by?: string | null
          permanently_rejected_notes?: string | null
          physical_assessment_by?: string | null
          pods?: number | null
          qm_action?: string | null
          qm_notes?: string | null
          qm_original_price?: number | null
          qm_reviewed_at?: string | null
          qm_reviewed_by?: string | null
          quality_note?: string | null
          reject_final?: boolean | null
          reject_outturn_price?: boolean | null
          sampling_order_id?: string | null
          sampling_order_number?: string | null
          status?: string
          stones?: number | null
          store_record_id?: string | null
          suggested_price: number
          system_assessment_by?: string | null
          updated_at?: string
        }
        Update: {
          admin_discretion_at?: string | null
          admin_discretion_buy?: boolean | null
          admin_discretion_by?: string | null
          admin_discretion_notes?: string | null
          admin_discretion_price?: number | null
          analysis_file_id?: string | null
          assessed_by?: string
          assessment_ref?: string | null
          batch_number?: string
          below12?: number | null
          calculator_captured_at?: string | null
          calculator_inputs?: Json | null
          calculator_note?: string | null
          calculator_price?: number | null
          calculator_ref_price?: number | null
          clean_d14?: number | null
          client_op_id?: string | null
          comments?: string | null
          created_at?: string
          date_assessed?: string
          final_price?: number | null
          fm?: number | null
          form_number?: string | null
          grn_printed?: boolean | null
          grn_printed_at?: string | null
          grn_printed_by?: string | null
          group1_defects?: number | null
          group2_defects?: number | null
          husks?: number | null
          id?: string
          moisture?: number
          outturn?: number | null
          outturn_price?: number | null
          permanently_rejected?: boolean
          permanently_rejected_at?: string | null
          permanently_rejected_by?: string | null
          permanently_rejected_notes?: string | null
          physical_assessment_by?: string | null
          pods?: number | null
          qm_action?: string | null
          qm_notes?: string | null
          qm_original_price?: number | null
          qm_reviewed_at?: string | null
          qm_reviewed_by?: string | null
          quality_note?: string | null
          reject_final?: boolean | null
          reject_outturn_price?: boolean | null
          sampling_order_id?: string | null
          sampling_order_number?: string | null
          status?: string
          stones?: number | null
          store_record_id?: string | null
          suggested_price?: number
          system_assessment_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quality_assessments_analysis_file_id_fkey"
            columns: ["analysis_file_id"]
            isOneToOne: false
            referencedRelation: "quality_analysis_files"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_daily_checklists: {
        Row: {
          batch_reviews_count: number | null
          calibration_done: boolean | null
          checklist_date: string
          completion_percentage: number | null
          created_at: string | null
          daily_report_submitted: boolean | null
          employee_email: string
          employee_name: string
          id: string
          reevaluations_count: number | null
          supplier_analysis_updated: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          batch_reviews_count?: number | null
          calibration_done?: boolean | null
          checklist_date?: string
          completion_percentage?: number | null
          created_at?: string | null
          daily_report_submitted?: boolean | null
          employee_email: string
          employee_name: string
          id?: string
          reevaluations_count?: number | null
          supplier_analysis_updated?: boolean | null
          updated_at?: string | null
        }
        Update: {
          batch_reviews_count?: number | null
          calibration_done?: boolean | null
          checklist_date?: string
          completion_percentage?: number | null
          created_at?: string | null
          daily_report_submitted?: boolean | null
          employee_email?: string
          employee_name?: string
          id?: string
          reevaluations_count?: number | null
          supplier_analysis_updated?: boolean | null
          updated_at?: string | null
        }
        Relationships: []
      }
      quality_dispatch_analyses: {
        Row: {
          analysed_by: string | null
          analysis_number: string | null
          approved_by: string | null
          bags_loaded: number | null
          batch_references: string | null
          below_screen_12: number | null
          coffee_type: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          cup_profile: string | null
          cup_score: number | null
          destination_buyer: string | null
          dispatch_date: string
          dispatch_form_id: string | null
          dispatch_location: string | null
          driver_name: string | null
          eudr_dispatch_report_id: string | null
          foreign_matter: number | null
          group1_defects: number | null
          group2_defects: number | null
          id: string
          moisture_content: number | null
          outturn: number | null
          pods_husks: number | null
          print_count: number
          printed_at: string | null
          remarks: string | null
          sample_weight_g: number | null
          sampled_by: string | null
          screen_15_plus: number | null
          status: string
          total_weight_kg: number | null
          truck_serial_number: string
          updated_at: string
          vehicle_registration: string | null
          verdict: string | null
        }
        ComputedFields: never
        Insert: {
          analysed_by?: string | null
          analysis_number?: string | null
          approved_by?: string | null
          bags_loaded?: number | null
          batch_references?: string | null
          below_screen_12?: number | null
          coffee_type?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          cup_profile?: string | null
          cup_score?: number | null
          destination_buyer?: string | null
          dispatch_date?: string
          dispatch_form_id?: string | null
          dispatch_location?: string | null
          driver_name?: string | null
          eudr_dispatch_report_id?: string | null
          foreign_matter?: number | null
          group1_defects?: number | null
          group2_defects?: number | null
          id?: string
          moisture_content?: number | null
          outturn?: number | null
          pods_husks?: number | null
          print_count?: number
          printed_at?: string | null
          remarks?: string | null
          sample_weight_g?: number | null
          sampled_by?: string | null
          screen_15_plus?: number | null
          status?: string
          total_weight_kg?: number | null
          truck_serial_number: string
          updated_at?: string
          vehicle_registration?: string | null
          verdict?: string | null
        }
        Update: {
          analysed_by?: string | null
          analysis_number?: string | null
          approved_by?: string | null
          bags_loaded?: number | null
          batch_references?: string | null
          below_screen_12?: number | null
          coffee_type?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          cup_profile?: string | null
          cup_score?: number | null
          destination_buyer?: string | null
          dispatch_date?: string
          dispatch_form_id?: string | null
          dispatch_location?: string | null
          driver_name?: string | null
          eudr_dispatch_report_id?: string | null
          foreign_matter?: number | null
          group1_defects?: number | null
          group2_defects?: number | null
          id?: string
          moisture_content?: number | null
          outturn?: number | null
          pods_husks?: number | null
          print_count?: number
          printed_at?: string | null
          remarks?: string | null
          sample_weight_g?: number | null
          sampled_by?: string | null
          screen_15_plus?: number | null
          status?: string
          total_weight_kg?: number | null
          truck_serial_number?: string
          updated_at?: string
          vehicle_registration?: string | null
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quality_dispatch_analyses_dispatch_form_id_fkey"
            columns: ["dispatch_form_id"]
            isOneToOne: false
            referencedRelation: "dispatch_monitoring_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_dispatch_analyses_eudr_dispatch_report_id_fkey"
            columns: ["eudr_dispatch_report_id"]
            isOneToOne: false
            referencedRelation: "eudr_dispatch_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_form_numbers: {
        Row: {
          created_at: string
          form_number: string
          id: string
          issued_by: string | null
          issued_by_name: string | null
          period_key: string
          seq: number
          used_by_assessment_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_number: string
          id?: string
          issued_by?: string | null
          issued_by_name?: string | null
          period_key: string
          seq: number
          used_by_assessment_id?: string | null
        }
        Update: {
          created_at?: string
          form_number?: string
          id?: string
          issued_by?: string | null
          issued_by_name?: string | null
          period_key?: string
          seq?: number
          used_by_assessment_id?: string | null
        }
        Relationships: []
      }
      quality_manager_approvals: {
        Row: {
          action: string
          approved_price: number | null
          assessment_id: string | null
          batch_number: string | null
          created_at: string
          id: string
          notes: string | null
          original_price: number | null
          reviewer_email: string | null
          reviewer_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          approved_price?: number | null
          assessment_id?: string | null
          batch_number?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          original_price?: number | null
          reviewer_email?: string | null
          reviewer_name?: string | null
          updated_at?: string
        }
        Update: {
          action?: string
          approved_price?: number | null
          assessment_id?: string | null
          batch_number?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          original_price?: number | null
          reviewer_email?: string | null
          reviewer_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      quality_outlook_checked_items: {
        Row: {
          created_at: string
          outcome: string
          source_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          outcome: string
          source_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          outcome?: string
          source_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      quality_outlook_sync_state: {
        Row: {
          attachment_cursor: number
          checked_attachments: number
          created_at: string
          cursor_path: string | null
          id: string
          last_error: string | null
          last_run_at: string | null
          last_success_at: string | null
          lease_token: string | null
          lease_until: string | null
          pause_reason: string | null
          paused: boolean
          recent_attachment_cursor: number
          recent_cursor_path: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_cursor?: number
          checked_attachments?: number
          created_at?: string
          cursor_path?: string | null
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          lease_token?: string | null
          lease_until?: string | null
          pause_reason?: string | null
          paused?: boolean
          recent_attachment_cursor?: number
          recent_cursor_path?: string | null
          updated_at?: string
        }
        Update: {
          attachment_cursor?: number
          checked_attachments?: number
          created_at?: string
          cursor_path?: string | null
          id?: string
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
          lease_token?: string | null
          lease_until?: string | null
          pause_reason?: string | null
          paused?: boolean
          recent_attachment_cursor?: number
          recent_cursor_path?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      quality_performance_tracking: {
        Row: {
          accuracy_score: number | null
          assessments_count: number | null
          created_at: string | null
          employee_email: string
          employee_name: string
          id: string
          issues_flagged: number | null
          overall_score: number | null
          period_end: string
          period_start: string
          reevaluations_count: number | null
          reports_submitted: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_score?: number | null
          assessments_count?: number | null
          created_at?: string | null
          employee_email: string
          employee_name: string
          id?: string
          issues_flagged?: number | null
          overall_score?: number | null
          period_end: string
          period_start: string
          reevaluations_count?: number | null
          reports_submitted?: number | null
          updated_at?: string | null
        }
        Update: {
          accuracy_score?: number | null
          assessments_count?: number | null
          created_at?: string | null
          employee_email?: string
          employee_name?: string
          id?: string
          issues_flagged?: number | null
          overall_score?: number | null
          period_end?: string
          period_start?: string
          reevaluations_count?: number | null
          reports_submitted?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      quality_recommendations: {
        Row: {
          created_at: string | null
          expected_impact: string | null
          id: string
          issue_identified: string
          recommendation: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string
          supplier_id: string | null
          supplier_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expected_impact?: string | null
          id?: string
          issue_identified: string
          recommendation: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by: string
          supplier_id?: string | null
          supplier_name: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          expected_impact?: string | null
          id?: string
          issue_identified?: string
          recommendation?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string
          supplier_id?: string | null
          supplier_name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quality_recommendations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_recommendations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_reevaluations: {
        Row: {
          batch_number: string
          comment: string | null
          created_at: string | null
          evaluated_at: string | null
          evaluated_by: string
          id: string
          moisture_variance: number | null
          new_fm: number | null
          new_group1: number | null
          new_group2: number | null
          new_husks: number | null
          new_moisture: number
          new_outturn: number
          new_pods: number | null
          original_assessment_id: string
          original_fm: number | null
          original_group1: number | null
          original_group2: number | null
          original_husks: number | null
          original_moisture: number | null
          original_outturn: number | null
          original_pods: number | null
          outturn_variance: number | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          comment?: string | null
          created_at?: string | null
          evaluated_at?: string | null
          evaluated_by: string
          id?: string
          moisture_variance?: never
          new_fm?: number | null
          new_group1?: number | null
          new_group2?: number | null
          new_husks?: number | null
          new_moisture: number
          new_outturn: number
          new_pods?: number | null
          original_assessment_id: string
          original_fm?: number | null
          original_group1?: number | null
          original_group2?: number | null
          original_husks?: number | null
          original_moisture?: number | null
          original_outturn?: number | null
          original_pods?: number | null
          outturn_variance?: never
        }
        Update: {
          batch_number?: string
          comment?: string | null
          created_at?: string | null
          evaluated_at?: string | null
          evaluated_by?: string
          id?: string
          moisture_variance?: never
          new_fm?: number | null
          new_group1?: number | null
          new_group2?: number | null
          new_husks?: number | null
          new_moisture?: number
          new_outturn?: number
          new_pods?: number | null
          original_assessment_id?: string
          original_fm?: number | null
          original_group1?: number | null
          original_group2?: number | null
          original_husks?: number | null
          original_moisture?: number | null
          original_outturn?: number | null
          original_pods?: number | null
          outturn_variance?: never
        }
        Relationships: [
          {
            foreignKeyName: "quality_reevaluations_original_assessment_id_fkey"
            columns: ["original_assessment_id"]
            isOneToOne: false
            referencedRelation: "quality_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_sampling_orders: {
        Row: {
          assessed_at: string | null
          assessed_by: string | null
          client_op_id: string | null
          created_at: string
          created_by_email: string
          created_by_name: string | null
          delivery_time: string
          finance_grn_attached_at: string | null
          finance_grn_attached_by: string | null
          finance_grn_number: string | null
          id: string
          linked_at: string | null
          linked_batch_number: string | null
          linked_store_record_id: string | null
          moisture_percent: number | null
          notes: string | null
          order_number: string | null
          printed_at: string | null
          received_at: string | null
          received_by: string | null
          received_grams: number | null
          received_observation: string | null
          sample_type: string
          sampled_by: string
          status: string
          supplier_name: string
          updated_at: string
          verification_code: string | null
        }
        ComputedFields: never
        Insert: {
          assessed_at?: string | null
          assessed_by?: string | null
          client_op_id?: string | null
          created_at?: string
          created_by_email: string
          created_by_name?: string | null
          delivery_time: string
          finance_grn_attached_at?: string | null
          finance_grn_attached_by?: string | null
          finance_grn_number?: string | null
          id?: string
          linked_at?: string | null
          linked_batch_number?: string | null
          linked_store_record_id?: string | null
          moisture_percent?: number | null
          notes?: string | null
          order_number?: string | null
          printed_at?: string | null
          received_at?: string | null
          received_by?: string | null
          received_grams?: number | null
          received_observation?: string | null
          sample_type: string
          sampled_by: string
          status?: string
          supplier_name: string
          updated_at?: string
          verification_code?: string | null
        }
        Update: {
          assessed_at?: string | null
          assessed_by?: string | null
          client_op_id?: string | null
          created_at?: string
          created_by_email?: string
          created_by_name?: string | null
          delivery_time?: string
          finance_grn_attached_at?: string | null
          finance_grn_attached_by?: string | null
          finance_grn_number?: string | null
          id?: string
          linked_at?: string | null
          linked_batch_number?: string | null
          linked_store_record_id?: string | null
          moisture_percent?: number | null
          notes?: string | null
          order_number?: string | null
          printed_at?: string | null
          received_at?: string | null
          received_by?: string | null
          received_grams?: number | null
          received_observation?: string | null
          sample_type?: string
          sampled_by?: string
          status?: string
          supplier_name?: string
          updated_at?: string
          verification_code?: string | null
        }
        Relationships: []
      }
      quick_analyses: {
        Row: {
          actual_ott: number | null
          clean_d14: number | null
          coffee_type: string
          created_at: string | null
          created_by: string
          discretion: number | null
          final_price: number | null
          fm: number | null
          gp1: number | null
          gp2: number | null
          husks: number | null
          id: string
          is_rejected: boolean | null
          less12: number | null
          moisture: number | null
          outturn: number | null
          outturn_price: number | null
          pods: number | null
          quality_note: string | null
          ref_price: number
          stones: number | null
          supplier_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          actual_ott?: number | null
          clean_d14?: number | null
          coffee_type: string
          created_at?: string | null
          created_by: string
          discretion?: number | null
          final_price?: number | null
          fm?: number | null
          gp1?: number | null
          gp2?: number | null
          husks?: number | null
          id?: string
          is_rejected?: boolean | null
          less12?: number | null
          moisture?: number | null
          outturn?: number | null
          outturn_price?: number | null
          pods?: number | null
          quality_note?: string | null
          ref_price: number
          stones?: number | null
          supplier_name: string
          updated_at?: string | null
        }
        Update: {
          actual_ott?: number | null
          clean_d14?: number | null
          coffee_type?: string
          created_at?: string | null
          created_by?: string
          discretion?: number | null
          final_price?: number | null
          fm?: number | null
          gp1?: number | null
          gp2?: number | null
          husks?: number | null
          id?: string
          is_rejected?: boolean | null
          less12?: number | null
          moisture?: number | null
          outturn?: number | null
          outturn_price?: number | null
          pods?: number | null
          quality_note?: string | null
          ref_price?: number
          stones?: number | null
          supplier_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      quotation_messages: {
        Row: {
          body: string
          channel: string
          created_at: string
          direction: string
          error: string | null
          id: string
          quotation_id: string
          recipient: string | null
          sent_by: string | null
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          created_at?: string
          direction?: string
          error?: string | null
          id?: string
          quotation_id: string
          recipient?: string | null
          sent_by?: string | null
          status?: string
          subject?: string | null
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          direction?: string
          error?: string | null
          id?: string
          quotation_id?: string
          recipient?: string | null
          sent_by?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotation_messages_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_revisions: {
        Row: {
          amount: number | null
          attached_by: string | null
          attached_by_email: string | null
          changes_summary: string | null
          created_at: string
          file_name: string | null
          file_path: string | null
          id: string
          previous_amount: number | null
          previous_file_name: string | null
          previous_file_path: string | null
          quotation_id: string
          revision_number: number
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          attached_by?: string | null
          attached_by_email?: string | null
          changes_summary?: string | null
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          previous_amount?: number | null
          previous_file_name?: string | null
          previous_file_path?: string | null
          quotation_id: string
          revision_number?: number
        }
        Update: {
          amount?: number | null
          attached_by?: string | null
          attached_by_email?: string | null
          changes_summary?: string | null
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          previous_amount?: number | null
          previous_file_name?: string | null
          previous_file_path?: string | null
          quotation_id?: string
          revision_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotation_revisions_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          amount: number | null
          approval_at: string | null
          approval_by: string | null
          approval_decision: string | null
          approval_notes: string | null
          assigned_to: string | null
          company_name: string
          contact_name: string | null
          created_at: string
          currency: string
          email: string | null
          file_name: string | null
          file_path: string | null
          finance_method: string | null
          finance_paid_at: string | null
          finance_paid_by: string | null
          finance_reference: string | null
          finance_status: string | null
          id: string
          notes: string | null
          phone: string | null
          procurement_at: string | null
          procurement_by: string | null
          procurement_decision: string | null
          procurement_notes: string | null
          reference: string | null
          status: string
          subject: string
          submitted_by: string | null
          submitted_by_email: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          approval_at?: string | null
          approval_by?: string | null
          approval_decision?: string | null
          approval_notes?: string | null
          assigned_to?: string | null
          company_name: string
          contact_name?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          file_name?: string | null
          file_path?: string | null
          finance_method?: string | null
          finance_paid_at?: string | null
          finance_paid_by?: string | null
          finance_reference?: string | null
          finance_status?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          procurement_at?: string | null
          procurement_by?: string | null
          procurement_decision?: string | null
          procurement_notes?: string | null
          reference?: string | null
          status?: string
          subject: string
          submitted_by?: string | null
          submitted_by_email?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          approval_at?: string | null
          approval_by?: string | null
          approval_decision?: string | null
          approval_notes?: string | null
          assigned_to?: string | null
          company_name?: string
          contact_name?: string | null
          created_at?: string
          currency?: string
          email?: string | null
          file_name?: string | null
          file_path?: string | null
          finance_method?: string | null
          finance_paid_at?: string | null
          finance_paid_by?: string | null
          finance_reference?: string | null
          finance_status?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          procurement_at?: string | null
          procurement_by?: string | null
          procurement_decision?: string | null
          procurement_notes?: string | null
          reference?: string | null
          status?: string
          subject?: string
          submitted_by?: string | null
          submitted_by_email?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          created_at: string
          doc_id: string
          doc_type: string
          id: string
          issued_at: string
          issued_by: string
          receipt_no: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_id: string
          doc_type: string
          id?: string
          issued_at?: string
          issued_by: string
          receipt_no: string
        }
        Update: {
          created_at?: string
          doc_id?: string
          doc_type?: string
          id?: string
          issued_at?: string
          issued_by?: string
          receipt_no?: string
        }
        Relationships: []
      }
      rejected_coffee: {
        Row: {
          action_taken: string
          created_at: string | null
          farmer_id: string | null
          farmer_name: string
          id: string
          kgs_rejected: number
          notes: string | null
          photo_url: string | null
          reason: string
          rejected_date: string | null
          reported_by: string
        }
        ComputedFields: never
        Insert: {
          action_taken: string
          created_at?: string | null
          farmer_id?: string | null
          farmer_name: string
          id?: string
          kgs_rejected: number
          notes?: string | null
          photo_url?: string | null
          reason: string
          rejected_date?: string | null
          reported_by: string
        }
        Update: {
          action_taken?: string
          created_at?: string | null
          farmer_id?: string | null
          farmer_name?: string
          id?: string
          kgs_rejected?: number
          notes?: string | null
          photo_url?: string | null
          reason?: string
          rejected_date?: string | null
          reported_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejected_coffee_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      remote_work_tasks: {
        Row: {
          assigned_by: string | null
          completed_at: string | null
          completion_note: string | null
          created_at: string
          details: string | null
          due_date: string
          employee_id: string
          id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          details?: string | null
          due_date?: string
          employee_id: string
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          completed_at?: string | null
          completion_note?: string | null
          created_at?: string
          details?: string | null
          due_date?: string
          employee_id?: string
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "remote_work_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_work_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_work_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      report_templates: {
        Row: {
          category: string
          created_at: string
          data_sources: NonNullable<Json>
          description: string
          frequency: string
          id: string
          is_active: boolean
          name: string
          supported_formats: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          data_sources?: NonNullable<Json>
          description: string
          frequency: string
          id?: string
          is_active?: boolean
          name: string
          supported_formats?: string[]
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          data_sources?: NonNullable<Json>
          description?: string
          frequency?: string
          id?: string
          is_active?: boolean
          name?: string
          supported_formats?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      reports: {
        Row: {
          category: string
          created_at: string
          description: string | null
          downloads: number | null
          file_size: string | null
          format: string
          generated_by: string | null
          id: string
          name: string
          status: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          downloads?: number | null
          file_size?: string | null
          format?: string
          generated_by?: string | null
          id?: string
          name: string
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          downloads?: number | null
          file_size?: string | null
          format?: string
          generated_by?: string | null
          id?: string
          name?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      requisitions: {
        Row: {
          account_code: string | null
          additional_approver_name: string | null
          additional_approver_position: string | null
          additional_approver_signature_date: string | null
          admin_approved: boolean | null
          admin_name: string | null
          admin_position: string | null
          admin_signature_date: string | null
          amount: number
          budget_code: string | null
          cost_center: string | null
          created_at: string
          created_by_department: string | null
          created_by_email: string
          created_by_employee_id: string | null
          created_by_name: string
          created_by_position: string | null
          currency: string | null
          deleted_at: string | null
          deleted_by: string | null
          department: string
          description: string | null
          disbursement_account_name: string | null
          disbursement_account_number: string | null
          disbursement_bank_name: string | null
          disbursement_method: string | null
          disbursement_phone: string | null
          finance_approved: boolean | null
          finance_name: string | null
          finance_notes: string | null
          finance_position: string | null
          finance_signature_date: string | null
          general_notes: string | null
          id: string
          journal_entry_created: boolean | null
          journal_entry_created_at: string | null
          journal_entry_created_by: string | null
          journal_entry_number: string | null
          metadata: Json | null
          original_requester_department: string | null
          original_requester_name: string | null
          original_requester_position: string | null
          original_requester_signature_date: string | null
          payment_method: string | null
          payment_notes: string | null
          payment_processed: boolean | null
          payment_processed_at: string | null
          payment_processed_by: string | null
          payment_processed_by_id: string | null
          payment_reference_number: string | null
          priority: string | null
          project_code: string | null
          receipts: Json | null
          receipts_count: number | null
          rejected: boolean | null
          rejected_at: string | null
          rejected_by: string | null
          rejected_by_id: string | null
          rejection_reason: string | null
          requisition_number: string
          stamp_issuing_authority: string | null
          stamp_received_date: string | null
          stamp_reference_number: string | null
          stamped_document_name: string
          stamped_document_size: number | null
          stamped_document_type: string | null
          stamped_document_uploaded_at: string | null
          stamped_document_url: string
          status: string | null
          supervisor_approved: boolean | null
          supervisor_name: string | null
          supervisor_position: string | null
          supervisor_signature_date: string | null
          supporting_documents: Json | null
          tax_amount: number | null
          tax_rate: number | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_code?: string | null
          additional_approver_name?: string | null
          additional_approver_position?: string | null
          additional_approver_signature_date?: string | null
          admin_approved?: boolean | null
          admin_name?: string | null
          admin_position?: string | null
          admin_signature_date?: string | null
          amount: number
          budget_code?: string | null
          cost_center?: string | null
          created_at?: string
          created_by_department?: string | null
          created_by_email: string
          created_by_employee_id?: string | null
          created_by_name: string
          created_by_position?: string | null
          currency?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          department: string
          description?: string | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved?: boolean | null
          finance_name?: string | null
          finance_notes?: string | null
          finance_position?: string | null
          finance_signature_date?: string | null
          general_notes?: string | null
          id?: string
          journal_entry_created?: boolean | null
          journal_entry_created_at?: string | null
          journal_entry_created_by?: string | null
          journal_entry_number?: string | null
          metadata?: Json | null
          original_requester_department?: string | null
          original_requester_name?: string | null
          original_requester_position?: string | null
          original_requester_signature_date?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          payment_processed?: boolean | null
          payment_processed_at?: string | null
          payment_processed_by?: string | null
          payment_processed_by_id?: string | null
          payment_reference_number?: string | null
          priority?: string | null
          project_code?: string | null
          receipts?: Json | null
          receipts_count?: number | null
          rejected?: boolean | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejected_by_id?: string | null
          rejection_reason?: string | null
          requisition_number: string
          stamp_issuing_authority?: string | null
          stamp_received_date?: string | null
          stamp_reference_number?: string | null
          stamped_document_name: string
          stamped_document_size?: number | null
          stamped_document_type?: string | null
          stamped_document_uploaded_at?: string | null
          stamped_document_url: string
          status?: string | null
          supervisor_approved?: boolean | null
          supervisor_name?: string | null
          supervisor_position?: string | null
          supervisor_signature_date?: string | null
          supporting_documents?: Json | null
          tax_amount?: number | null
          tax_rate?: number | null
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          account_code?: string | null
          additional_approver_name?: string | null
          additional_approver_position?: string | null
          additional_approver_signature_date?: string | null
          admin_approved?: boolean | null
          admin_name?: string | null
          admin_position?: string | null
          admin_signature_date?: string | null
          amount?: number
          budget_code?: string | null
          cost_center?: string | null
          created_at?: string
          created_by_department?: string | null
          created_by_email?: string
          created_by_employee_id?: string | null
          created_by_name?: string
          created_by_position?: string | null
          currency?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          department?: string
          description?: string | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved?: boolean | null
          finance_name?: string | null
          finance_notes?: string | null
          finance_position?: string | null
          finance_signature_date?: string | null
          general_notes?: string | null
          id?: string
          journal_entry_created?: boolean | null
          journal_entry_created_at?: string | null
          journal_entry_created_by?: string | null
          journal_entry_number?: string | null
          metadata?: Json | null
          original_requester_department?: string | null
          original_requester_name?: string | null
          original_requester_position?: string | null
          original_requester_signature_date?: string | null
          payment_method?: string | null
          payment_notes?: string | null
          payment_processed?: boolean | null
          payment_processed_at?: string | null
          payment_processed_by?: string | null
          payment_processed_by_id?: string | null
          payment_reference_number?: string | null
          priority?: string | null
          project_code?: string | null
          receipts?: Json | null
          receipts_count?: number | null
          rejected?: boolean | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejected_by_id?: string | null
          rejection_reason?: string | null
          requisition_number?: string
          stamp_issuing_authority?: string | null
          stamp_received_date?: string | null
          stamp_reference_number?: string | null
          stamped_document_name?: string
          stamped_document_size?: number | null
          stamped_document_type?: string | null
          stamped_document_uploaded_at?: string | null
          stamped_document_url?: string
          status?: string | null
          supervisor_approved?: boolean | null
          supervisor_name?: string | null
          supervisor_position?: string | null
          supervisor_signature_date?: string | null
          supporting_documents?: Json | null
          tax_amount?: number | null
          tax_rate?: number | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      risk_assessments: {
        Row: {
          assessment_content: string
          created_at: string
          data_summary: Json | null
          generated_at: string
          generated_by_name: string
          generated_by_role: string | null
          generated_by_user_id: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assessment_content: string
          created_at?: string
          data_summary?: Json | null
          generated_at?: string
          generated_by_name: string
          generated_by_role?: string | null
          generated_by_user_id?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          assessment_content?: string
          created_at?: string
          data_summary?: Json | null
          generated_at?: string
          generated_by_name?: string
          generated_by_role?: string | null
          generated_by_user_id?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      role_change_audit: {
        Row: {
          actor_role: string | null
          actor_user_id: string | null
          block_reason: string | null
          created_at: string
          id: string
          new_role: string | null
          old_role: string | null
          operation: string
          raw_new: Json | null
          raw_old: Json | null
          target_user_id: string | null
          was_blocked: boolean
        }
        ComputedFields: never
        Insert: {
          actor_role?: string | null
          actor_user_id?: string | null
          block_reason?: string | null
          created_at?: string
          id?: string
          new_role?: string | null
          old_role?: string | null
          operation: string
          raw_new?: Json | null
          raw_old?: Json | null
          target_user_id?: string | null
          was_blocked?: boolean
        }
        Update: {
          actor_role?: string | null
          actor_user_id?: string | null
          block_reason?: string | null
          created_at?: string
          id?: string
          new_role?: string | null
          old_role?: string | null
          operation?: string
          raw_new?: Json | null
          raw_old?: Json | null
          target_user_id?: string | null
          was_blocked?: boolean
        }
        Relationships: []
      }
      salary_adjustments: {
        Row: {
          agreement_reference: string | null
          created_at: string
          created_by: string
          employee_email: string
          end_date: string
          id: string
          pay_percentage: number
          reason: string
          start_date: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_reference?: string | null
          created_at?: string
          created_by?: string
          employee_email: string
          end_date: string
          id?: string
          pay_percentage: number
          reason: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          agreement_reference?: string | null
          created_at?: string
          created_by?: string
          employee_email?: string
          end_date?: string
          id?: string
          pay_percentage?: number
          reason?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      salary_advance_payments: {
        Row: {
          advance_id: string
          amount_paid: number
          approved_by: string | null
          created_at: string
          employee_email: string
          id: string
          payment_date: string
          salary_request_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          advance_id: string
          amount_paid: number
          approved_by?: string | null
          created_at?: string
          employee_email: string
          id?: string
          payment_date?: string
          salary_request_id?: string | null
          status?: string
        }
        Update: {
          advance_id?: string
          amount_paid?: number
          approved_by?: string | null
          created_at?: string
          employee_email?: string
          id?: string
          payment_date?: string
          salary_request_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_advance_payments_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "employee_salary_advances"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_auto_invest: {
        Row: {
          created_at: string
          employee_name: string
          fixed_amount: number | null
          id: string
          invest_type: string
          is_enabled: boolean
          last_processed_at: string | null
          percentage: number | null
          updated_at: string
          user_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_name: string
          fixed_amount?: number | null
          id?: string
          invest_type?: string
          is_enabled?: boolean
          last_processed_at?: string | null
          percentage?: number | null
          updated_at?: string
          user_email: string
          user_id: string
        }
        Update: {
          created_at?: string
          employee_name?: string
          fixed_amount?: number | null
          id?: string
          invest_type?: string
          is_enabled?: boolean
          last_processed_at?: string | null
          percentage?: number | null
          updated_at?: string
          user_email?: string
          user_id?: string
        }
        Relationships: []
      }
      salary_payslips: {
        Row: {
          allowances: number
          base_salary: number
          created_at: string
          deductions: number
          employee_id: string
          employee_id_number: string
          employee_name: string
          generated_date: string
          gross_salary: number
          id: string
          net_salary: number
          pay_period_month: number
          pay_period_year: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowances?: number
          base_salary?: number
          created_at?: string
          deductions?: number
          employee_id: string
          employee_id_number: string
          employee_name: string
          generated_date?: string
          gross_salary?: number
          id?: string
          net_salary?: number
          pay_period_month: number
          pay_period_year: number
          status?: string
          updated_at?: string
        }
        Update: {
          allowances?: number
          base_salary?: number
          created_at?: string
          deductions?: number
          employee_id?: string
          employee_id_number?: string
          employee_name?: string
          generated_date?: string
          gross_salary?: number
          id?: string
          net_salary?: number
          pay_period_month?: number
          pay_period_year?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_payslips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_payslips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_payslips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_remittance_agreements: {
        Row: {
          agreement_date: string
          created_at: string
          created_by: string | null
          employee_email: string
          employee_id: string | null
          employee_name: string | null
          id: string
          notes: string | null
          percentage: number
          recipient_name: string
          recipient_phone: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_date?: string
          created_at?: string
          created_by?: string | null
          employee_email: string
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          notes?: string | null
          percentage: number
          recipient_name: string
          recipient_phone: string
          status?: string
          updated_at?: string
        }
        Update: {
          agreement_date?: string
          created_at?: string
          created_by?: string | null
          employee_email?: string
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          notes?: string | null
          percentage?: number
          recipient_name?: string
          recipient_phone?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      salary_remittance_payments: {
        Row: {
          agreement_id: string | null
          amount: number
          created_at: string
          employee_email: string
          employee_name: string | null
          id: string
          month: string
          net_salary: number
          payroll_run_id: string | null
          percentage: number
          recipient_name: string | null
          recipient_phone: string
          updated_at: string
          yo_raw_response: string | null
          yo_reference: string | null
          yo_status: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          amount: number
          created_at?: string
          employee_email: string
          employee_name?: string | null
          id?: string
          month: string
          net_salary: number
          payroll_run_id?: string | null
          percentage: number
          recipient_name?: string | null
          recipient_phone: string
          updated_at?: string
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string | null
        }
        Update: {
          agreement_id?: string | null
          amount?: number
          created_at?: string
          employee_email?: string
          employee_name?: string | null
          id?: string
          month?: string
          net_salary?: number
          payroll_run_id?: string | null
          percentage?: number
          recipient_name?: string | null
          recipient_phone?: string
          updated_at?: string
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_remittance_payments_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "salary_remittance_agreements"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_contracts: {
        Row: {
          contract_date: string
          created_at: string
          customer_id: string | null
          customer_name: string
          delivery_date: string
          id: string
          price: number
          quantity: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_date?: string
          created_at?: string
          customer_id?: string | null
          customer_name: string
          delivery_date: string
          id?: string
          price: number
          quantity: string
          status?: string
          updated_at?: string
        }
        Update: {
          contract_date?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          delivery_date?: string
          id?: string
          price?: number
          quantity?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_inventory_tracking: {
        Row: {
          batch_number: string | null
          coffee_record_id: string
          coffee_type: string
          created_at: string | null
          created_by: string | null
          customer_name: string | null
          id: string
          notes: string | null
          payment_method: string | null
          price_per_kg: number | null
          quantity_kg: number
          sale_date: string | null
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          batch_number?: string | null
          coffee_record_id: string
          coffee_type: string
          created_at?: string | null
          created_by?: string | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          price_per_kg?: number | null
          quantity_kg: number
          sale_date?: string | null
          sale_id: string
        }
        Update: {
          batch_number?: string | null
          coffee_record_id?: string
          coffee_type?: string
          created_at?: string | null
          created_by?: string | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          price_per_kg?: number | null
          quantity_kg?: number
          sale_date?: string | null
          sale_id?: string
        }
        Relationships: []
      }
      sales_transactions: {
        Row: {
          client_op_id: string | null
          coffee_type: string
          created_at: string
          customer: string
          date: string
          driver_details: string
          grn_file_name: string | null
          grn_file_url: string | null
          id: string
          moisture: string | null
          status: string
          total_amount: number
          truck_details: string
          unit_price: number
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          client_op_id?: string | null
          coffee_type: string
          created_at?: string
          customer: string
          date: string
          driver_details: string
          grn_file_name?: string | null
          grn_file_url?: string | null
          id?: string
          moisture?: string | null
          status?: string
          total_amount: number
          truck_details: string
          unit_price: number
          updated_at?: string
          weight: number
        }
        Update: {
          client_op_id?: string | null
          coffee_type?: string
          created_at?: string
          customer?: string
          date?: string
          driver_details?: string
          grn_file_name?: string | null
          grn_file_url?: string | null
          id?: string
          moisture?: string | null
          status?: string
          total_amount?: number
          truck_details?: string
          unit_price?: number
          updated_at?: string
          weight?: number
        }
        Relationships: []
      }
      scheduled_meetings: {
        Row: {
          call_id: string | null
          created_at: string
          department: string | null
          ended_at: string | null
          host_user_id: string
          id: string
          kind: string
          scheduled_date: string
          scheduled_for: string
          started_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          call_id?: string | null
          created_at?: string
          department?: string | null
          ended_at?: string | null
          host_user_id: string
          id?: string
          kind: string
          scheduled_date: string
          scheduled_for: string
          started_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          call_id?: string | null
          created_at?: string
          department?: string | null
          ended_at?: string | null
          host_user_id?: string
          id?: string
          kind?: string
          scheduled_date?: string
          scheduled_for?: string
          started_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_meetings_call_id_fkey"
            columns: ["call_id"]
            isOneToOne: false
            referencedRelation: "group_calls"
            referencedColumns: ["id"]
          },
        ]
      }
      search_history: {
        Row: {
          created_at: string
          id: string
          result_count: number
          search_term: string
          searched_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          result_count?: number
          search_term: string
          searched_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          result_count?: number
          search_term?: string
          searched_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sent_emails_log: {
        Row: {
          created_at: string | null
          error_message: string | null
          id: string
          idempotency_key: string | null
          metadata: Json | null
          recipient_email: string
          status: string | null
          subject: string | null
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json | null
          recipient_email: string
          status?: string | null
          subject?: string | null
          template_name: string
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string | null
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      service_provider_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          initiated_by: string
          initiated_by_name: string
          notes: string | null
          payment_method: string
          payment_provider: string | null
          receiver_name: string | null
          receiver_phone: string
          service_description: string
          total_amount: number
          updated_at: string
          withdraw_charge: number
          yo_raw_response: string | null
          yo_reference: string | null
          yo_status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          initiated_by: string
          initiated_by_name: string
          notes?: string | null
          payment_method?: string
          payment_provider?: string | null
          receiver_name?: string | null
          receiver_phone: string
          service_description: string
          total_amount?: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          initiated_by?: string
          initiated_by_name?: string
          notes?: string | null
          payment_method?: string
          payment_provider?: string | null
          receiver_name?: string | null
          receiver_phone?: string
          service_description?: string
          total_amount?: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Relationships: []
      }
      service_providers: {
        Row: {
          account_name: string | null
          account_number: string | null
          alternative_phone: string | null
          bank_name: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          service_category: string
          updated_at: string
          vendor_number: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          alternative_phone?: string | null
          bank_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          service_category?: string
          updated_at?: string
          vendor_number?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          alternative_phone?: string | null
          bank_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          service_category?: string
          updated_at?: string
          vendor_number?: string
        }
        Relationships: []
      }
      shipments: {
        Row: {
          bags: number
          created_at: string | null
          customer_name: string
          departure_date: string | null
          destination: string
          eta: string | null
          id: string
          status: string
          updated_at: string | null
          vessel_name: string | null
        }
        ComputedFields: never
        Insert: {
          bags: number
          created_at?: string | null
          customer_name: string
          departure_date?: string | null
          destination: string
          eta?: string | null
          id?: string
          status?: string
          updated_at?: string | null
          vessel_name?: string | null
        }
        Update: {
          bags?: number
          created_at?: string | null
          customer_name?: string
          departure_date?: string | null
          destination?: string
          eta?: string | null
          id?: string
          status?: string
          updated_at?: string | null
          vessel_name?: string | null
        }
        Relationships: []
      }
      sms_evaluations: {
        Row: {
          ai_importance: string | null
          ai_reason: string | null
          ai_repeat: boolean | null
          ai_status: string
          ai_suggested_route: string | null
          created_at: string
          id: string
          message_preview: string | null
          message_type: string | null
          recipient_phone: string
          route: string | null
          rule_decision: string
          rule_reason: string | null
        }
        ComputedFields: never
        Insert: {
          ai_importance?: string | null
          ai_reason?: string | null
          ai_repeat?: boolean | null
          ai_status?: string
          ai_suggested_route?: string | null
          created_at?: string
          id?: string
          message_preview?: string | null
          message_type?: string | null
          recipient_phone: string
          route?: string | null
          rule_decision: string
          rule_reason?: string | null
        }
        Update: {
          ai_importance?: string | null
          ai_reason?: string | null
          ai_repeat?: boolean | null
          ai_status?: string
          ai_suggested_route?: string | null
          created_at?: string
          id?: string
          message_preview?: string | null
          message_type?: string | null
          recipient_phone?: string
          route?: string | null
          rule_decision?: string
          rule_reason?: string | null
        }
        Relationships: []
      }
      sms_failures: {
        Row: {
          created_at: string
          department: string | null
          failure_reason: string | null
          id: string
          role: string | null
          user_email: string
          user_name: string | null
          user_phone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          failure_reason?: string | null
          id?: string
          role?: string | null
          user_email: string
          user_name?: string | null
          user_phone: string
        }
        Update: {
          created_at?: string
          department?: string | null
          failure_reason?: string | null
          id?: string
          role?: string | null
          user_email?: string
          user_name?: string | null
          user_phone?: string
        }
        Relationships: []
      }
      sms_logs: {
        Row: {
          created_at: string
          credits_used: number | null
          department: string | null
          failure_reason: string | null
          id: string
          last_retry_at: string | null
          max_retries: number | null
          message_content: string
          message_type: string
          next_retry_at: string | null
          provider: string | null
          provider_response: Json | null
          recipient_email: string | null
          recipient_name: string | null
          recipient_phone: string
          request_id: string | null
          retry_count: number | null
          status: string
          triggered_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_used?: number | null
          department?: string | null
          failure_reason?: string | null
          id?: string
          last_retry_at?: string | null
          max_retries?: number | null
          message_content: string
          message_type?: string
          next_retry_at?: string | null
          provider?: string | null
          provider_response?: Json | null
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone: string
          request_id?: string | null
          retry_count?: number | null
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          credits_used?: number | null
          department?: string | null
          failure_reason?: string | null
          id?: string
          last_retry_at?: string | null
          max_retries?: number | null
          message_content?: string
          message_type?: string
          next_retry_at?: string | null
          provider?: string | null
          provider_response?: Json | null
          recipient_email?: string | null
          recipient_name?: string | null
          recipient_phone?: string
          request_id?: string | null
          retry_count?: number | null
          status?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sms_notification_queue: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message: string
          notification_type: string
          recipient_email: string
          recipient_phone: string | null
          reference_id: string | null
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message: string
          notification_type: string
          recipient_email: string
          recipient_phone?: string | null
          reference_id?: string | null
          sent_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message?: string
          notification_type?: string
          recipient_email?: string
          recipient_phone?: string | null
          reference_id?: string | null
          sent_at?: string | null
          status?: string
        }
        Relationships: []
      }
      staff_onboarding: {
        Row: {
          auth_user_id: string
          created_at: string
          created_by: string | null
          details: NonNullable<Json>
          employee_id: string
          id: string
          job_application_id: string | null
          lessons_done: string[]
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_by_user_id: string | null
          status: string
          submitted_at: string | null
          training_completed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          created_at?: string
          created_by?: string | null
          details?: NonNullable<Json>
          employee_id: string
          id?: string
          job_application_id?: string | null
          lessons_done?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_user_id?: string | null
          status?: string
          submitted_at?: string | null
          training_completed_at?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          created_by?: string | null
          details?: NonNullable<Json>
          employee_id?: string
          id?: string
          job_application_id?: string | null
          lessons_done?: string[]
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_by_user_id?: string | null
          status?: string
          submitted_at?: string | null
          training_completed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff_record_actions: {
        Row: {
          action: string
          created_at: string
          id: string
          record_id: string | null
          table_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          record_id?: string | null
          table_name: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          record_id?: string | null
          table_name?: string
          user_id?: string
        }
        Relationships: []
      }
      statutory_liabilities: {
        Row: {
          amount: number
          created_at: string
          employee_email: string | null
          employee_id: string | null
          employee_name: string | null
          id: string
          month: string
          payroll_run_id: string | null
          remittance_ref: string | null
          remitted_at: string | null
          salary_payment_id: string | null
          status: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          employee_email?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          month: string
          payroll_run_id?: string | null
          remittance_ref?: string | null
          remitted_at?: string | null
          salary_payment_id?: string | null
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          employee_email?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          month?: string
          payroll_run_id?: string | null
          remittance_ref?: string | null
          remitted_at?: string | null
          salary_payment_id?: string | null
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "statutory_liabilities_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_locations: {
        Row: {
          capacity: number
          created_at: string
          current_occupancy: number | null
          id: string
          name: string
          occupancy_percentage: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          current_occupancy?: number | null
          id?: string
          name: string
          occupancy_percentage?: number | null
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          current_occupancy?: number | null
          id?: string
          name?: string
          occupancy_percentage?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      store_clearance_forms: {
        Row: {
          approved_by: string | null
          attachments: NonNullable<Json>
          clearance_date: string
          coffee_type: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          delivery_note_number: string | null
          destination_buyer: string | null
          dispatch_report_id: string | null
          driver_name: string | null
          driver_phone: string | null
          form_number: string | null
          id: string
          items: NonNullable<Json>
          procurement_confirmed_at: string | null
          procurement_confirmed_by: string | null
          procurement_status: string
          received_by_driver: string | null
          released_by: string | null
          remarks: string | null
          sale_attached_at: string | null
          sale_attached_by: string | null
          sale_basis: string | null
          sale_id: string | null
          total_bags: number
          total_weight_kg: number
          updated_at: string
          vehicle_registration: string | null
          warehouse: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          attachments?: NonNullable<Json>
          clearance_date?: string
          coffee_type?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          delivery_note_number?: string | null
          destination_buyer?: string | null
          dispatch_report_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          form_number?: string | null
          id?: string
          items?: NonNullable<Json>
          procurement_confirmed_at?: string | null
          procurement_confirmed_by?: string | null
          procurement_status?: string
          received_by_driver?: string | null
          released_by?: string | null
          remarks?: string | null
          sale_attached_at?: string | null
          sale_attached_by?: string | null
          sale_basis?: string | null
          sale_id?: string | null
          total_bags?: number
          total_weight_kg?: number
          updated_at?: string
          vehicle_registration?: string | null
          warehouse?: string | null
        }
        Update: {
          approved_by?: string | null
          attachments?: NonNullable<Json>
          clearance_date?: string
          coffee_type?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          delivery_note_number?: string | null
          destination_buyer?: string | null
          dispatch_report_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          form_number?: string | null
          id?: string
          items?: NonNullable<Json>
          procurement_confirmed_at?: string | null
          procurement_confirmed_by?: string | null
          procurement_status?: string
          received_by_driver?: string | null
          released_by?: string | null
          remarks?: string | null
          sale_attached_at?: string | null
          sale_attached_by?: string | null
          sale_basis?: string | null
          sale_id?: string | null
          total_bags?: number
          total_weight_kg?: number
          updated_at?: string
          vehicle_registration?: string | null
          warehouse?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_clearance_forms_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_clearance_forms_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      store_damaged_bags: {
        Row: {
          action_taken: string | null
          bags_affected: number
          batch_number: string
          coffee_record_id: string | null
          created_at: string
          damage_type: string
          estimated_loss_kg: number
          id: string
          notes: string | null
          reported_by: string
          reported_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          bags_affected?: number
          batch_number: string
          coffee_record_id?: string | null
          created_at?: string
          damage_type: string
          estimated_loss_kg?: number
          id?: string
          notes?: string | null
          reported_by: string
          reported_date?: string
          status?: string
        }
        Update: {
          action_taken?: string | null
          bags_affected?: number
          batch_number?: string
          coffee_record_id?: string | null
          created_at?: string
          damage_type?: string
          estimated_loss_kg?: number
          id?: string
          notes?: string | null
          reported_by?: string
          reported_date?: string
          status?: string
        }
        Relationships: []
      }
      store_delivery_verifications: {
        Row: {
          coffee_record_id: string
          created_at: string
          id: string
          notes: string | null
          recorded_bags: number | null
          recorded_kg: number | null
          updated_at: string
          verified_at: string
          verified_bags: number
          verified_by: string
          verified_by_user: string
          verified_kg: number
        }
        ComputedFields: never
        Insert: {
          coffee_record_id: string
          created_at?: string
          id?: string
          notes?: string | null
          recorded_bags?: number | null
          recorded_kg?: number | null
          updated_at?: string
          verified_at?: string
          verified_bags: number
          verified_by: string
          verified_by_user: string
          verified_kg: number
        }
        Update: {
          coffee_record_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          recorded_bags?: number | null
          recorded_kg?: number | null
          updated_at?: string
          verified_at?: string
          verified_bags?: number
          verified_by?: string
          verified_by_user?: string
          verified_kg?: number
        }
        Relationships: []
      }
      store_records: {
        Row: {
          batch_number: string | null
          buyer_name: string | null
          created_at: string
          created_by: string
          from_location: string | null
          id: string
          inventory_item_id: string | null
          notes: string | null
          price_per_kg: number | null
          quantity_bags: number
          quantity_kg: number
          reference_number: string | null
          status: string
          supplier_name: string | null
          to_location: string | null
          total_value: number | null
          transaction_date: string
          transaction_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_number?: string | null
          buyer_name?: string | null
          created_at?: string
          created_by: string
          from_location?: string | null
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          price_per_kg?: number | null
          quantity_bags?: number
          quantity_kg?: number
          reference_number?: string | null
          status?: string
          supplier_name?: string | null
          to_location?: string | null
          total_value?: number | null
          transaction_date?: string
          transaction_type?: string
          updated_at?: string
        }
        Update: {
          batch_number?: string | null
          buyer_name?: string | null
          created_at?: string
          created_by?: string
          from_location?: string | null
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          price_per_kg?: number | null
          quantity_bags?: number
          quantity_kg?: number
          reference_number?: string | null
          status?: string
          supplier_name?: string | null
          to_location?: string | null
          total_value?: number | null
          transaction_date?: string
          transaction_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_records_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      store_report_form_numbers: {
        Row: {
          created_at: string
          form_number: string
          id: string
          issued_by: string | null
          issued_by_name: string | null
          period_key: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_number: string
          id?: string
          issued_by?: string | null
          issued_by_name?: string | null
          period_key: string
          seq: number
        }
        Update: {
          created_at?: string
          form_number?: string
          id?: string
          issued_by?: string | null
          issued_by_name?: string | null
          period_key?: string
          seq?: number
        }
        Relationships: []
      }
      store_reports: {
        Row: {
          advances_given: number
          attachment_name: string | null
          attachment_url: string | null
          average_buying_price: number
          bags_left: number
          bags_sold: number
          coffee_type: string
          comments: string | null
          created_at: string
          date: string
          delivery_note_name: string | null
          delivery_note_url: string | null
          dispatch_report_name: string | null
          dispatch_report_url: string | null
          id: string
          input_by: string
          kilograms_bought: number
          kilograms_left: number
          kilograms_sold: number
          kilograms_unbought: number
          scanner_used: string | null
          sold_to: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advances_given?: number
          attachment_name?: string | null
          attachment_url?: string | null
          average_buying_price?: number
          bags_left?: number
          bags_sold?: number
          coffee_type: string
          comments?: string | null
          created_at?: string
          date?: string
          delivery_note_name?: string | null
          delivery_note_url?: string | null
          dispatch_report_name?: string | null
          dispatch_report_url?: string | null
          id?: string
          input_by: string
          kilograms_bought?: number
          kilograms_left?: number
          kilograms_sold?: number
          kilograms_unbought?: number
          scanner_used?: string | null
          sold_to?: string | null
          updated_at?: string
        }
        Update: {
          advances_given?: number
          attachment_name?: string | null
          attachment_url?: string | null
          average_buying_price?: number
          bags_left?: number
          bags_sold?: number
          coffee_type?: string
          comments?: string | null
          created_at?: string
          date?: string
          delivery_note_name?: string | null
          delivery_note_url?: string | null
          dispatch_report_name?: string | null
          dispatch_report_url?: string | null
          id?: string
          input_by?: string
          kilograms_bought?: number
          kilograms_left?: number
          kilograms_sold?: number
          kilograms_unbought?: number
          scanner_used?: string | null
          sold_to?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      store_stock_verifications: {
        Row: {
          created_at: string
          discrepancy_bags: number | null
          discrepancy_kg: number | null
          id: string
          notes: string | null
          physical_total_bags: number
          physical_total_kg: number
          status: string
          system_total_bags: number
          system_total_kg: number
          verification_date: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discrepancy_bags?: never
          discrepancy_kg?: never
          id?: string
          notes?: string | null
          physical_total_bags?: number
          physical_total_kg?: number
          status?: string
          system_total_bags?: number
          system_total_kg?: number
          verification_date?: string
          verified_by: string
        }
        Update: {
          created_at?: string
          discrepancy_bags?: never
          discrepancy_kg?: never
          id?: string
          notes?: string | null
          physical_total_bags?: number
          physical_total_kg?: number
          status?: string
          system_total_bags?: number
          system_total_kg?: number
          verification_date?: string
          verified_by?: string
        }
        Relationships: []
      }
      store_weighing_tickets: {
        Row: {
          approved_by: string | null
          bags: number
          buyer_name: string
          clearance_form_id: string | null
          coffee_type: string
          created_at: string
          created_by: string | null
          driver_name: string | null
          gross_weight_kg: number
          id: string
          net_weight_kg: number | null
          released_by: string
          remarks: string | null
          tare_weight_kg: number
          ticket_number: string | null
          updated_at: string
          vehicle_registration: string | null
          weighed_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          bags?: number
          buyer_name: string
          clearance_form_id?: string | null
          coffee_type: string
          created_at?: string
          created_by?: string | null
          driver_name?: string | null
          gross_weight_kg: number
          id?: string
          net_weight_kg?: never
          released_by: string
          remarks?: string | null
          tare_weight_kg?: number
          ticket_number?: string | null
          updated_at?: string
          vehicle_registration?: string | null
          weighed_at?: string
        }
        Update: {
          approved_by?: string | null
          bags?: number
          buyer_name?: string
          clearance_form_id?: string | null
          coffee_type?: string
          created_at?: string
          created_by?: string | null
          driver_name?: string | null
          gross_weight_kg?: number
          id?: string
          net_weight_kg?: never
          released_by?: string
          remarks?: string | null
          tare_weight_kg?: number
          ticket_number?: string | null
          updated_at?: string
          vehicle_registration?: string | null
          weighed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_weighing_tickets_clearance_form_id_fkey"
            columns: ["clearance_form_id"]
            isOneToOne: false
            referencedRelation: "store_clearance_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_advances: {
        Row: {
          amount_ugx: number
          created_at: string
          description: string | null
          id: string
          is_closed: boolean
          issued_at: string
          issued_by: string
          outstanding_ugx: number
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_ugx: number
          created_at?: string
          description?: string | null
          id?: string
          is_closed?: boolean
          issued_at?: string
          issued_by: string
          outstanding_ugx: number
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount_ugx?: number
          created_at?: string
          description?: string | null
          id?: string
          is_closed?: boolean
          issued_at?: string
          issued_by?: string
          outstanding_ugx?: number
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_advances_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_advances_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_contract_deliveries: {
        Row: {
          coffee_record_id: string | null
          contract_id: string
          created_at: string | null
          created_by: string
          delivered_kg: number
          delivery_date: string
          id: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          coffee_record_id?: string | null
          contract_id: string
          created_at?: string | null
          created_by: string
          delivered_kg: number
          delivery_date?: string
          id?: string
          notes?: string | null
        }
        Update: {
          coffee_record_id?: string | null
          contract_id?: string
          created_at?: string | null
          created_by?: string
          delivered_kg?: number
          delivery_date?: string
          id?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_contract_deliveries_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "supplier_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_contracts: {
        Row: {
          advance_given: number | null
          approval_status: string | null
          approved_at: string | null
          approved_by: string | null
          contract_type: string
          created_at: string | null
          date: string
          id: string
          kilograms_expected: number
          price_per_kg: number
          status: string | null
          supplier_id: string | null
          supplier_name: string
          updated_at: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          advance_given?: number | null
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          contract_type: string
          created_at?: string | null
          date: string
          id?: string
          kilograms_expected: number
          price_per_kg: number
          status?: string | null
          supplier_id?: string | null
          supplier_name: string
          updated_at?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          advance_given?: number | null
          approval_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          contract_type?: string
          created_at?: string | null
          date?: string
          id?: string
          kilograms_expected?: number
          price_per_kg?: number
          status?: string | null
          supplier_id?: string | null
          supplier_name?: string
          updated_at?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: []
      }
      supplier_expenses: {
        Row: {
          amount_ugx: number
          category: string | null
          created_at: string
          description: string
          expense_date: string
          id: string
          is_closed: boolean
          notes: string | null
          outstanding_ugx: number
          recorded_by: string | null
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_ugx: number
          category?: string | null
          created_at?: string
          description: string
          expense_date?: string
          id?: string
          is_closed?: boolean
          notes?: string | null
          outstanding_ugx: number
          recorded_by?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount_ugx?: number
          category?: string | null
          created_at?: string
          description?: string
          expense_date?: string
          id?: string
          is_closed?: boolean
          notes?: string | null
          outstanding_ugx?: number
          recorded_by?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_ledger_entries: {
        Row: {
          advance_id: string | null
          bags: number
          balance_after_ugx: number
          created_at: string
          created_by: string | null
          credit_ugx: number
          debit_ugx: number
          description: string | null
          entry_date: string
          entry_type: string
          id: string
          kilograms: number
          lot_id: string | null
          payment_id: string | null
          reference: string | null
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          advance_id?: string | null
          bags?: number
          balance_after_ugx?: number
          created_at?: string
          created_by?: string | null
          credit_ugx?: number
          debit_ugx?: number
          description?: string | null
          entry_date?: string
          entry_type: string
          id?: string
          kilograms?: number
          lot_id?: string | null
          payment_id?: string | null
          reference?: string | null
          supplier_id: string
        }
        Update: {
          advance_id?: string | null
          bags?: number
          balance_after_ugx?: number
          created_at?: string
          created_by?: string | null
          credit_ugx?: number
          debit_ugx?: number
          description?: string | null
          entry_date?: string
          entry_type?: string
          id?: string
          kilograms?: number
          lot_id?: string | null
          payment_id?: string | null
          reference?: string | null
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_ledger_entries_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "supplier_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments_report"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_ledger_entries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payment_allocations: {
        Row: {
          allocated_amount_ugx: number
          created_at: string
          created_by: string | null
          id: string
          lot_id: string
          payment_id: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          allocated_amount_ugx: number
          created_at?: string
          created_by?: string | null
          id?: string
          lot_id: string
          payment_id: string
          supplier_id: string
        }
        Update: {
          allocated_amount_ugx?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lot_id?: string
          payment_id?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payment_allocations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_allocations_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "supplier_payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "supplier_payments_report"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_allocations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payment_allocations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payments: {
        Row: {
          advance_recovered_ugx: number
          amount_paid_ugx: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          external_reference: string | null
          gross_payable_ugx: number
          id: string
          is_duplicate: boolean | null
          lot_id: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes: string | null
          payment_date: string
          processed_at: string | null
          provider_message: string | null
          provider_name: string | null
          provider_response: Json | null
          provider_status: string | null
          reference: string | null
          requested_at: string
          requested_by: string
          status: Database["public"]["Enums"]["payment_status"]
          supplier_id: string | null
          transaction_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advance_recovered_ugx?: number
          amount_paid_ugx: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          external_reference?: string | null
          gross_payable_ugx: number
          id?: string
          is_duplicate?: boolean | null
          lot_id?: string | null
          method: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          payment_date?: string
          processed_at?: string | null
          provider_message?: string | null
          provider_name?: string | null
          provider_response?: Json | null
          provider_status?: string | null
          reference?: string | null
          requested_at?: string
          requested_by: string
          status?: Database["public"]["Enums"]["payment_status"]
          supplier_id?: string | null
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          advance_recovered_ugx?: number
          amount_paid_ugx?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          external_reference?: string | null
          gross_payable_ugx?: number
          id?: string
          is_duplicate?: boolean | null
          lot_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          notes?: string | null
          payment_date?: string
          processed_at?: string | null
          provider_message?: string | null
          provider_name?: string | null
          provider_response?: Json | null
          provider_status?: string | null
          reference?: string | null
          requested_at?: string
          requested_by?: string
          status?: Database["public"]["Enums"]["payment_status"]
          supplier_id?: string | null
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payments_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_statement_prints: {
        Row: {
          closing_balance_ugx: number
          id: string
          notes: string | null
          opening_balance_ugx: number
          printed_at: string
          printed_by: string
          statement_from: string | null
          statement_to: string | null
          supplier_id: string
          total_advance_recoveries_ugx: number
          total_deliveries_ugx: number
          total_payments_ugx: number
        }
        ComputedFields: never
        Insert: {
          closing_balance_ugx?: number
          id?: string
          notes?: string | null
          opening_balance_ugx?: number
          printed_at?: string
          printed_by: string
          statement_from?: string | null
          statement_to?: string | null
          supplier_id: string
          total_advance_recoveries_ugx?: number
          total_deliveries_ugx?: number
          total_payments_ugx?: number
        }
        Update: {
          closing_balance_ugx?: number
          id?: string
          notes?: string | null
          opening_balance_ugx?: number
          printed_at?: string
          printed_by?: string
          statement_from?: string | null
          statement_to?: string | null
          supplier_id?: string
          total_advance_recoveries_ugx?: number
          total_deliveries_ugx?: number
          total_payments_ugx?: number
        }
        Relationships: [
          {
            foreignKeyName: "supplier_statement_prints_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_statement_prints_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_subcontracts: {
        Row: {
          buyer_contract_id: string | null
          contract_ref: string
          contract_size: string
          created_at: string
          created_by: string | null
          cuttings: string | null
          delivery_station: string
          duration: string | null
          id: string
          moisture: number | null
          net_weight: number
          outturn: number | null
          price_per_kg: number
          price_subject_to_uprisal: boolean | null
          status: string | null
          supplier_id: string | null
          supplier_name: string
          terms: string | null
          total_fm: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_contract_id?: string | null
          contract_ref: string
          contract_size: string
          created_at?: string
          created_by?: string | null
          cuttings?: string | null
          delivery_station: string
          duration?: string | null
          id?: string
          moisture?: number | null
          net_weight: number
          outturn?: number | null
          price_per_kg: number
          price_subject_to_uprisal?: boolean | null
          status?: string | null
          supplier_id?: string | null
          supplier_name: string
          terms?: string | null
          total_fm?: number | null
          updated_at?: string
        }
        Update: {
          buyer_contract_id?: string | null
          contract_ref?: string
          contract_size?: string
          created_at?: string
          created_by?: string | null
          cuttings?: string | null
          delivery_station?: string
          duration?: string | null
          id?: string
          moisture?: number | null
          net_weight?: number
          outturn?: number | null
          price_per_kg?: number
          price_subject_to_uprisal?: boolean | null
          status?: string | null
          supplier_id?: string | null
          supplier_name?: string
          terms?: string | null
          total_fm?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_subcontracts_buyer_contract_id_fkey"
            columns: ["buyer_contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_subcontracts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_subcontracts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          account_name: string | null
          account_number: string | null
          alternative_phone: string | null
          bank_name: string | null
          code: string
          created_at: string
          date_registered: string
          email: string | null
          id: string
          name: string
          opening_balance: number
          origin: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          alternative_phone?: string | null
          bank_name?: string | null
          code: string
          created_at?: string
          date_registered?: string
          email?: string | null
          id?: string
          name: string
          opening_balance?: number
          origin: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          alternative_phone?: string | null
          bank_name?: string | null
          code?: string
          created_at?: string
          date_registered?: string
          email?: string | null
          id?: string
          name?: string
          opening_balance?: number
          origin?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      support_staff_per_diem: {
        Row: {
          amount: number
          created_at: string
          description: string
          external_request_id: string | null
          id: string
          initiated_by: string
          initiated_by_name: string
          national_id: string | null
          notes: string | null
          payment_method: string
          receiver_name: string
          receiver_phone: string
          total_amount: number
          updated_at: string
          withdraw_charge: number
          yo_raw_response: string | null
          yo_reference: string | null
          yo_status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description: string
          external_request_id?: string | null
          id?: string
          initiated_by: string
          initiated_by_name: string
          national_id?: string | null
          notes?: string | null
          payment_method?: string
          receiver_name: string
          receiver_phone: string
          total_amount: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          external_request_id?: string | null
          id?: string
          initiated_by?: string
          initiated_by_name?: string
          national_id?: string | null
          notes?: string | null
          payment_method?: string
          receiver_name?: string
          receiver_phone?: string
          total_amount?: number
          updated_at?: string
          withdraw_charge?: number
          yo_raw_response?: string | null
          yo_reference?: string | null
          yo_status?: string
        }
        Relationships: []
      }
      support_ticket_replies: {
        Row: {
          author_email: string | null
          author_name: string
          author_type: string
          author_user_id: string | null
          created_at: string
          id: string
          is_internal_note: boolean
          message: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_email?: string | null
          author_name: string
          author_type: string
          author_user_id?: string | null
          created_at?: string
          id?: string
          is_internal_note?: boolean
          message: string
          ticket_id: string
        }
        Update: {
          author_email?: string | null
          author_name?: string
          author_type?: string
          author_user_id?: string | null
          created_at?: string
          id?: string
          is_internal_note?: boolean
          message?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string | null
          closed_at: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string | null
          id: string
          message: string
          metadata: NonNullable<Json>
          priority: string
          resolved_at: string | null
          source: string
          status: string
          subject: string
          ticket_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: string | null
          closed_at?: string | null
          created_at?: string
          customer_email: string
          customer_name: string
          customer_phone?: string | null
          id?: string
          message: string
          metadata?: NonNullable<Json>
          priority?: string
          resolved_at?: string | null
          source?: string
          status?: string
          subject: string
          ticket_code: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: string | null
          closed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string | null
          id?: string
          message?: string
          metadata?: NonNullable<Json>
          priority?: string
          resolved_at?: string | null
          source?: string
          status?: string
          subject?: string
          ticket_code?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_console_logs: {
        Row: {
          created_at: string
          id: string
          level: string
          message: string
          metadata: Json | null
          source: string | null
          stack_trace: string | null
          url: string | null
          user_agent: string | null
          user_department: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level: string
          message: string
          metadata?: Json | null
          source?: string | null
          stack_trace?: string | null
          url?: string | null
          user_agent?: string | null
          user_department?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          message?: string
          metadata?: Json | null
          source?: string | null
          stack_trace?: string | null
          url?: string | null
          user_agent?: string | null
          user_department?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      system_errors: {
        Row: {
          component: string
          created_at: string
          description: string
          error_type: string
          id: string
          metadata: Json | null
          recommendation: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          stack_trace: string | null
          status: string
          title: string
          updated_at: string
          url: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          component: string
          created_at?: string
          description: string
          error_type: string
          id?: string
          metadata?: Json | null
          recommendation?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity: string
          stack_trace?: string | null
          status?: string
          title: string
          updated_at?: string
          url?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          component?: string
          created_at?: string
          description?: string
          error_type?: string
          id?: string
          metadata?: Json | null
          recommendation?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          stack_trace?: string | null
          status?: string
          title?: string
          updated_at?: string
          url?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      system_maintenance: {
        Row: {
          activated_at: string | null
          activated_by: string | null
          created_at: string
          expected_back_online: string | null
          id: string
          is_active: boolean
          reason: string | null
          recovery_key: string | null
          recovery_phone: string | null
          recovery_pin: string | null
          recovery_sms_sent: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          activated_by?: string | null
          created_at?: string
          expected_back_online?: string | null
          id?: string
          is_active?: boolean
          reason?: string | null
          recovery_key?: string | null
          recovery_phone?: string | null
          recovery_pin?: string | null
          recovery_sms_sent?: boolean | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          activated_by?: string | null
          created_at?: string
          expected_back_online?: string | null
          id?: string
          is_active?: boolean
          reason?: string | null
          recovery_key?: string | null
          recovery_phone?: string | null
          recovery_pin?: string | null
          recovery_sms_sent?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      system_red_flags: {
        Row: {
          assigned_to: string | null
          created_at: string
          department: string
          details: NonNullable<Json>
          fingerprint: string
          first_detected_at: string
          id: string
          last_detected_at: string
          resolved_at: string | null
          review_notes: string | null
          review_path: string
          rule_key: string
          severity: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          department: string
          details?: NonNullable<Json>
          fingerprint: string
          first_detected_at?: string
          id?: string
          last_detected_at?: string
          resolved_at?: string | null
          review_notes?: string | null
          review_path: string
          rule_key: string
          severity: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          department?: string
          details?: NonNullable<Json>
          fingerprint?: string
          first_detected_at?: string
          id?: string
          last_detected_at?: string
          resolved_at?: string | null
          review_notes?: string | null
          review_path?: string
          rule_key?: string
          severity?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          setting_key: string
          setting_value: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          setting_key: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          setting_key?: string
          setting_value?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      teams_leave_processed: {
        Row: {
          created_at: string
          message_id: string
          note: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          message_id: string
          note?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          message_id?: string
          note?: string | null
          status?: string
        }
        Relationships: []
      }
      time_deductions: {
        Row: {
          created_at: string
          created_by: string
          deducted_in_payment_id: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone: string | null
          hours_missed: number
          id: string
          month: string
          rate_per_hour: number
          reason: string | null
          sms_sent: boolean | null
          total_deduction: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          deducted_in_payment_id?: string | null
          employee_email: string
          employee_id: string
          employee_name: string
          employee_phone?: string | null
          hours_missed?: number
          id?: string
          month: string
          rate_per_hour?: number
          reason?: string | null
          sms_sent?: boolean | null
          total_deduction?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deducted_in_payment_id?: string | null
          employee_email?: string
          employee_id?: string
          employee_name?: string
          employee_phone?: string | null
          hours_missed?: number
          id?: string
          month?: string
          rate_per_hour?: number
          reason?: string | null
          sms_sent?: boolean | null
          total_deduction?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_deductions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_allocation_entries: {
        Row: {
          business_date: string
          clearance_id: string | null
          contract_id: string | null
          created_at: string
          created_by: string
          id: string
          kg: number
          request_key: string
          reversal_reason: string | null
          reversed_at: string | null
          reversed_by: string | null
          sale_id: string | null
          spot_reason: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          business_date: string
          clearance_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          kg: number
          request_key: string
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          sale_id?: string | null
          spot_reason?: string | null
          status?: string
        }
        Update: {
          business_date?: string
          clearance_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          kg?: number
          request_key?: string
          reversal_reason?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          sale_id?: string | null
          spot_reason?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_allocation_entries_clearance_id_fkey"
            columns: ["clearance_id"]
            isOneToOne: false
            referencedRelation: "store_clearance_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_allocation_entries_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_allocation_entries_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_exceptions: {
        Row: {
          clearance_id: string | null
          contract_id: string | null
          created_at: string
          created_by: string
          details: string | null
          due_date: string | null
          id: string
          kind: string
          owner: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          sale_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          clearance_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by: string
          details?: string | null
          due_date?: string | null
          id?: string
          kind: string
          owner?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          sale_id?: string | null
          status?: string
        }
        Update: {
          clearance_id?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string
          details?: string | null
          due_date?: string | null
          id?: string
          kind?: string
          owner?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          sale_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_exceptions_clearance_id_fkey"
            columns: ["clearance_id"]
            isOneToOne: false
            referencedRelation: "store_clearance_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_exceptions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "buyer_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_exceptions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      trainee_progress: {
        Row: {
          completed_at: string | null
          completed_steps: number[]
          created_at: string
          current_step: number
          employee_email: string | null
          employee_id: string
          id: string
          started_at: string
          total_steps: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_steps?: number[]
          created_at?: string
          current_step?: number
          employee_email?: string | null
          employee_id: string
          id?: string
          started_at?: string
          total_steps?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completed_steps?: number[]
          created_at?: string
          current_step?: number
          employee_email?: string | null
          employee_id?: string
          id?: string
          started_at?: string
          total_steps?: number
          updated_at?: string
        }
        Relationships: []
      }
      training_simulations: {
        Row: {
          batch_number: string
          coffee_type: string
          completed_at: string | null
          correct_decision: string | null
          correct_price: number | null
          created_at: string | null
          id: string
          is_correct: boolean | null
          score: number | null
          simulated_defects: Json | null
          simulated_moisture: number
          simulated_outturn: number
          trainee_decision: string | null
          trainee_email: string
          trainee_name: string
          trainee_price: number | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          coffee_type?: string
          completed_at?: string | null
          correct_decision?: string | null
          correct_price?: number | null
          created_at?: string | null
          id?: string
          is_correct?: boolean | null
          score?: number | null
          simulated_defects?: Json | null
          simulated_moisture: number
          simulated_outturn: number
          trainee_decision?: string | null
          trainee_email: string
          trainee_name: string
          trainee_price?: number | null
        }
        Update: {
          batch_number?: string
          coffee_type?: string
          completed_at?: string | null
          correct_decision?: string | null
          correct_price?: number | null
          created_at?: string | null
          id?: string
          is_correct?: boolean | null
          score?: number | null
          simulated_defects?: Json | null
          simulated_moisture?: number
          simulated_outturn?: number
          trainee_decision?: string | null
          trainee_email?: string
          trainee_name?: string
          trainee_price?: number | null
        }
        Relationships: []
      }
      transfer_reversal_requests: {
        Row: {
          amount: number
          created_at: string
          id: string
          is_partial: boolean | null
          ledger_entry_id: string
          pending_remainder: number | null
          reason: string
          receiver_email: string | null
          receiver_name: string | null
          receiver_user_id: string
          requested_at: string
          reversed_amount: number | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sender_email: string | null
          sender_name: string | null
          sender_user_id: string
          status: string
          tx_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          is_partial?: boolean | null
          ledger_entry_id: string
          pending_remainder?: number | null
          reason: string
          receiver_email?: string | null
          receiver_name?: string | null
          receiver_user_id: string
          requested_at?: string
          reversed_amount?: number | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_email?: string | null
          sender_name?: string | null
          sender_user_id: string
          status?: string
          tx_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          is_partial?: boolean | null
          ledger_entry_id?: string
          pending_remainder?: number | null
          reason?: string
          receiver_email?: string | null
          receiver_name?: string | null
          receiver_user_id?: string
          requested_at?: string
          reversed_amount?: number | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sender_email?: string | null
          sender_name?: string | null
          sender_user_id?: string
          status?: string
          tx_id?: string
        }
        Relationships: []
      }
      treasury_account_entries: {
        Row: {
          account_code: string
          amount: number
          balance_after: number
          counter_account: string | null
          created_at: string
          description: string | null
          direction: string
          id: string
          ledger_entry_id: string | null
          metadata: NonNullable<Json>
          performed_by: string | null
          reference: string | null
          related_user_email: string | null
          related_user_name: string | null
        }
        ComputedFields: never
        Insert: {
          account_code: string
          amount: number
          balance_after: number
          counter_account?: string | null
          created_at?: string
          description?: string | null
          direction: string
          id?: string
          ledger_entry_id?: string | null
          metadata?: NonNullable<Json>
          performed_by?: string | null
          reference?: string | null
          related_user_email?: string | null
          related_user_name?: string | null
        }
        Update: {
          account_code?: string
          amount?: number
          balance_after?: number
          counter_account?: string | null
          created_at?: string
          description?: string | null
          direction?: string
          id?: string
          ledger_entry_id?: string | null
          metadata?: NonNullable<Json>
          performed_by?: string | null
          reference?: string | null
          related_user_email?: string | null
          related_user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treasury_account_entries_account_code_fkey"
            columns: ["account_code"]
            isOneToOne: false
            referencedRelation: "treasury_accounts"
            referencedColumns: ["code"]
          },
        ]
      }
      treasury_accounts: {
        Row: {
          allow_negative: boolean
          balance: number
          code: string
          created_at: string
          description: string | null
          is_active: boolean
          kind: string
          last_alert_at: string | null
          low_balance_threshold: number
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_negative?: boolean
          balance?: number
          code: string
          created_at?: string
          description?: string | null
          is_active?: boolean
          kind?: string
          last_alert_at?: string | null
          low_balance_threshold?: number
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          allow_negative?: boolean
          balance?: number
          code?: string
          created_at?: string
          description?: string | null
          is_active?: boolean
          kind?: string
          last_alert_at?: string | null
          low_balance_threshold?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      treasury_alerts: {
        Row: {
          account_code: string | null
          alert_type: string
          amount_required: number | null
          balance_at_alert: number | null
          created_at: string
          id: string
          message: string
          metadata: NonNullable<Json>
          notification_attempts: number
          notification_claimed_at: string | null
          notification_last_error: string | null
          notified_at: string | null
          reference: string | null
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_code?: string | null
          alert_type: string
          amount_required?: number | null
          balance_at_alert?: number | null
          created_at?: string
          id?: string
          message: string
          metadata?: NonNullable<Json>
          notification_attempts?: number
          notification_claimed_at?: string | null
          notification_last_error?: string | null
          notified_at?: string | null
          reference?: string | null
          resolved_at?: string | null
        }
        Update: {
          account_code?: string | null
          alert_type?: string
          amount_required?: number | null
          balance_at_alert?: number | null
          created_at?: string
          id?: string
          message?: string
          metadata?: NonNullable<Json>
          notification_attempts?: number
          notification_claimed_at?: string | null
          notification_last_error?: string | null
          notified_at?: string | null
          reference?: string | null
          resolved_at?: string | null
        }
        Relationships: []
      }
      treasury_momo_deposits: {
        Row: {
          account_code: string
          amount: number
          completed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          initiated_by: string
          net_amount: number | null
          note: string | null
          phone: string
          posted: boolean
          provider: string
          provider_fee: number
          provider_reference: string | null
          reference: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_code?: string
          amount: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          initiated_by: string
          net_amount?: number | null
          note?: string | null
          phone: string
          posted?: boolean
          provider: string
          provider_fee?: number
          provider_reference?: string | null
          reference: string
          status?: string
          updated_at?: string
        }
        Update: {
          account_code?: string
          amount?: number
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          initiated_by?: string
          net_amount?: number | null
          note?: string | null
          phone?: string
          posted?: boolean
          provider?: string
          provider_fee?: number
          provider_reference?: string | null
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      treasury_nightly_reconciliations: {
        Row: {
          completed_at: string | null
          created_at: string
          email_result: Json | null
          id: string
          run_date: string
          started_at: string
          status: string
          summary: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          email_result?: Json | null
          id?: string
          run_date: string
          started_at?: string
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          email_result?: Json | null
          id?: string
          run_date?: string
          started_at?: string
          status?: string
          summary?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      treasury_pool_balance: {
        Row: {
          bank_balance: number
          cash_balance: number
          current_balance: number
          id: number
          last_yo_synced_at: string | null
          last_yo_synced_balance: number | null
          updated_at: string
          yo_balance: number
        }
        ComputedFields: never
        Insert: {
          bank_balance?: number
          cash_balance?: number
          current_balance?: number
          id?: number
          last_yo_synced_at?: string | null
          last_yo_synced_balance?: number | null
          updated_at?: string
          yo_balance?: number
        }
        Update: {
          bank_balance?: number
          cash_balance?: number
          current_balance?: number
          id?: number
          last_yo_synced_at?: string | null
          last_yo_synced_balance?: number | null
          updated_at?: string
          yo_balance?: number
        }
        Relationships: []
      }
      treasury_pool_entries: {
        Row: {
          amount: number
          balance_after: number | null
          category: Database["public"]["Enums"]["treasury_category"]
          channel: Database["public"]["Enums"]["treasury_channel"]
          created_at: string
          description: string | null
          direction: Database["public"]["Enums"]["treasury_direction"]
          id: string
          metadata: Json | null
          performed_by: string | null
          reference: string | null
          related_user_email: string | null
          related_user_name: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after?: number | null
          category: Database["public"]["Enums"]["treasury_category"]
          channel?: Database["public"]["Enums"]["treasury_channel"]
          created_at?: string
          description?: string | null
          direction: Database["public"]["Enums"]["treasury_direction"]
          id?: string
          metadata?: Json | null
          performed_by?: string | null
          reference?: string | null
          related_user_email?: string | null
          related_user_name?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number | null
          category?: Database["public"]["Enums"]["treasury_category"]
          channel?: Database["public"]["Enums"]["treasury_channel"]
          created_at?: string
          description?: string | null
          direction?: Database["public"]["Enums"]["treasury_direction"]
          id?: string
          metadata?: Json | null
          performed_by?: string | null
          reference?: string | null
          related_user_email?: string | null
          related_user_name?: string | null
        }
        Relationships: []
      }
      user_accounts: {
        Row: {
          created_at: string
          current_balance: number
          id: string
          salary_approved: number
          total_earned: number
          total_withdrawn: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_balance?: number
          id?: string
          salary_approved?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_balance?: number
          id?: string
          salary_approved?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          activity_date: string
          activity_type: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reward_amount: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_date?: string
          activity_type: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reward_amount?: number | null
          user_id: string
        }
        Update: {
          activity_date?: string
          activity_type?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reward_amount?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_fraud_locks: {
        Row: {
          created_at: string | null
          id: string
          is_locked: boolean | null
          locked_at: string | null
          reason: string | null
          unlock_code: string
          unlocked_at: string | null
          unlocked_by: string | null
          user_email: string
          user_id: string
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          locked_at?: string | null
          reason?: string | null
          unlock_code: string
          unlocked_at?: string | null
          unlocked_by?: string | null
          user_email: string
          user_id: string
          user_name?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_locked?: boolean | null
          locked_at?: string | null
          reason?: string | null
          unlock_code?: string
          unlocked_at?: string | null
          unlocked_by?: string | null
          user_email?: string
          user_id?: string
          user_name?: string | null
        }
        Relationships: []
      }
      user_presence: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          device_model: string | null
          device_type: string | null
          ip_address: string | null
          last_seen: string
          latitude: number | null
          location_address: string | null
          longitude: number | null
          os: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          device_model?: string | null
          device_type?: string | null
          ip_address?: string | null
          last_seen?: string
          latitude?: number | null
          location_address?: string | null
          longitude?: number | null
          os?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          device_model?: string | null
          device_type?: string | null
          ip_address?: string | null
          last_seen?: string
          latitude?: number | null
          location_address?: string | null
          longitude?: number | null
          os?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_push_tokens: {
        Row: {
          created_at: string | null
          id: string
          platform: string | null
          token: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          platform?: string | null
          token: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          platform?: string | null
          token?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          can_approve_transactions: boolean | null
          can_fully_approve: boolean | null
          can_record_deposits: boolean | null
          created_at: string | null
          created_by: string | null
          id: string
          max_approval_amount: number | null
          role: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_approve_transactions?: boolean | null
          can_fully_approve?: boolean | null
          can_record_deposits?: boolean | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          max_approval_amount?: number | null
          role: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          can_approve_transactions?: boolean | null
          can_fully_approve?: boolean | null
          can_record_deposits?: boolean | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          max_approval_amount?: number | null
          role?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_security_questions: {
        Row: {
          answer_1_hash: string
          answer_2_hash: string
          answer_3_hash: string
          created_at: string | null
          id: string
          is_active: boolean | null
          question_1: string
          question_2: string
          question_3: string
          updated_at: string | null
          user_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer_1_hash: string
          answer_2_hash: string
          answer_3_hash: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          question_1: string
          question_2: string
          question_3: string
          updated_at?: string | null
          user_email: string
          user_id: string
        }
        Update: {
          answer_1_hash?: string
          answer_2_hash?: string
          answer_3_hash?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          question_1?: string
          question_2?: string
          question_3?: string
          updated_at?: string | null
          user_email?: string
          user_id?: string
        }
        Relationships: []
      }
      user_session_logs: {
        Row: {
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          device_model: string | null
          device_type: string | null
          employee_email: string | null
          employee_name: string | null
          id: string
          ip_address: string | null
          latitude: number | null
          location_address: string | null
          login_at: string
          logout_at: string | null
          longitude: number | null
          os: string | null
          session_date: string | null
          session_duration_minutes: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_model?: string | null
          device_type?: string | null
          employee_email?: string | null
          employee_name?: string | null
          id?: string
          ip_address?: string | null
          latitude?: number | null
          location_address?: string | null
          login_at?: string
          logout_at?: string | null
          longitude?: number | null
          os?: string | null
          session_date?: string | null
          session_duration_minutes?: number | null
          user_id: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          device_model?: string | null
          device_type?: string | null
          employee_email?: string | null
          employee_name?: string | null
          id?: string
          ip_address?: string | null
          latitude?: number | null
          location_address?: string | null
          login_at?: string
          logout_at?: string | null
          longitude?: number | null
          os?: string | null
          session_date?: string | null
          session_duration_minutes?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          created_at: string
          device_info: string | null
          id: string
          ip_address: string | null
          is_active: boolean
          last_activity: string
          session_token: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_info?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean
          last_activity?: string
          session_token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device_info?: string | null
          id?: string
          ip_address?: string | null
          is_active?: boolean
          last_activity?: string
          session_token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ussd_advance_requests: {
        Row: {
          amount: number
          approval_request_id: string | null
          created_at: string
          disbursement_attempted_at: string | null
          disbursement_completed_at: string | null
          disbursement_error: string | null
          disbursement_reference: string | null
          disbursement_status: string
          employee_id: string | null
          id: string
          phone: string
          requester_name: string | null
          status: string
          updated_at: string
          ussd_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          approval_request_id?: string | null
          created_at?: string
          disbursement_attempted_at?: string | null
          disbursement_completed_at?: string | null
          disbursement_error?: string | null
          disbursement_reference?: string | null
          disbursement_status?: string
          employee_id?: string | null
          id?: string
          phone: string
          requester_name?: string | null
          status?: string
          updated_at?: string
          ussd_reference?: string | null
        }
        Update: {
          amount?: number
          approval_request_id?: string | null
          created_at?: string
          disbursement_attempted_at?: string | null
          disbursement_completed_at?: string | null
          disbursement_error?: string | null
          disbursement_reference?: string | null
          disbursement_status?: string
          employee_id?: string | null
          id?: string
          phone?: string
          requester_name?: string | null
          status?: string
          updated_at?: string
          ussd_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ussd_advance_requests_approval_request_id_fkey"
            columns: ["approval_request_id"]
            isOneToOne: false
            referencedRelation: "approval_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      ussd_payment_logs: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          narrative: string | null
          phone: string | null
          raw_payload: string | null
          reference: string
          status: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          narrative?: string | null
          phone?: string | null
          raw_payload?: string | null
          reference: string
          status?: string
          transaction_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          narrative?: string | null
          phone?: string | null
          raw_payload?: string | null
          reference?: string
          status?: string
          transaction_id?: string | null
        }
        Relationships: []
      }
      ussd_services: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          service_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          service_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          service_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      v3_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          after_data: Json | null
          before_data: Json | null
          branch_id: string | null
          created_at: string
          device: string | null
          entity_id: string | null
          entity_type: string
          id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          after_data?: Json | null
          before_data?: Json | null
          branch_id?: string | null
          created_at?: string
          device?: string | null
          entity_id?: string | null
          entity_type: string
          id?: string
          reason?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          after_data?: Json | null
          before_data?: Json | null
          branch_id?: string | null
          created_at?: string
          device?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      v3_branches: {
        Row: {
          active: boolean
          approval_limit: number
          code: string
          created_at: string
          float_balance: number
          id: string
          is_head_office: boolean
          location: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approval_limit?: number
          code: string
          created_at?: string
          float_balance?: number
          id?: string
          is_head_office?: boolean
          location?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          approval_limit?: number
          code?: string
          created_at?: string
          float_balance?: number
          id?: string
          is_head_office?: boolean
          location?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      v3_coffee_types: {
        Row: {
          active: boolean
          category: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      v3_contract_allocations: {
        Row: {
          allocated_by: string | null
          batch_id: string | null
          contract_id: string
          created_at: string
          id: string
          kilograms: number
        }
        ComputedFields: never
        Insert: {
          allocated_by?: string | null
          batch_id?: string | null
          contract_id: string
          created_at?: string
          id?: string
          kilograms: number
        }
        Update: {
          allocated_by?: string | null
          batch_id?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          kilograms?: number
        }
        Relationships: [
          {
            foreignKeyName: "v3_contract_allocations_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "v3_stock_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_contract_allocations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "v3_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_contracts: {
        Row: {
          allocated_kg: number
          attachments: NonNullable<Json>
          coffee_type: string
          contract_number: string
          contract_type: string
          counterparty_country: string | null
          counterparty_name: string
          created_at: string
          created_by: string | null
          currency: string
          delivery_from: string | null
          delivery_to: string | null
          grade: string | null
          id: string
          incoterm: string | null
          payment_terms: string | null
          price: number
          quality_spec: string | null
          quantity_kg: number
          shipped_kg: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allocated_kg?: number
          attachments?: NonNullable<Json>
          coffee_type: string
          contract_number: string
          contract_type?: string
          counterparty_country?: string | null
          counterparty_name: string
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_from?: string | null
          delivery_to?: string | null
          grade?: string | null
          id?: string
          incoterm?: string | null
          payment_terms?: string | null
          price: number
          quality_spec?: string | null
          quantity_kg: number
          shipped_kg?: number
          status?: string
          updated_at?: string
        }
        Update: {
          allocated_kg?: number
          attachments?: NonNullable<Json>
          coffee_type?: string
          contract_number?: string
          contract_type?: string
          counterparty_country?: string | null
          counterparty_name?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          delivery_from?: string | null
          delivery_to?: string | null
          grade?: string | null
          id?: string
          incoterm?: string | null
          payment_terms?: string | null
          price?: number
          quality_spec?: string | null
          quantity_kg?: number
          shipped_kg?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      v3_export_documents: {
        Row: {
          amount: number | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          currency: string | null
          document_type: string
          expiry_date: string | null
          file_url: string | null
          id: string
          issue_date: string | null
          issuing_body: string | null
          mandatory: boolean
          reference: string | null
          shipment_id: string
          status: string
          updated_at: string
          uploaded_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string | null
          document_type: string
          expiry_date?: string | null
          file_url?: string | null
          id?: string
          issue_date?: string | null
          issuing_body?: string | null
          mandatory?: boolean
          reference?: string | null
          shipment_id: string
          status?: string
          updated_at?: string
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string | null
          document_type?: string
          expiry_date?: string | null
          file_url?: string | null
          id?: string
          issue_date?: string | null
          issuing_body?: string | null
          mandatory?: boolean
          reference?: string | null
          shipment_id?: string
          status?: string
          updated_at?: string
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "v3_export_documents_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "v3_export_shipments"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_export_shipments: {
        Row: {
          bags: number
          booking_reference: string | null
          coffee_type: string | null
          container_number: string | null
          container_tare_kg: number | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          customs_cleared_at: string | null
          customs_reference: string | null
          customs_status: string | null
          cutoff_date: string | null
          destination_country: string | null
          eta: string | null
          etd: string | null
          fumigation_required: boolean
          grade: string | null
          id: string
          loaded_kg: number
          loading_approved_at: string | null
          loading_approved_by: string | null
          notes: string | null
          photos: NonNullable<Json>
          planned_kg: number
          port_of_discharge: string | null
          port_of_loading: string | null
          quality_approved: boolean
          quality_approved_by: string | null
          seal_number: string | null
          shipment_number: string
          shipping_line: string | null
          status: Database["public"]["Enums"]["v3_shipment_status"]
          updated_at: string
          vessel_name: string | null
          voyage_number: string | null
        }
        ComputedFields: never
        Insert: {
          bags?: number
          booking_reference?: string | null
          coffee_type?: string | null
          container_number?: string | null
          container_tare_kg?: number | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          customs_cleared_at?: string | null
          customs_reference?: string | null
          customs_status?: string | null
          cutoff_date?: string | null
          destination_country?: string | null
          eta?: string | null
          etd?: string | null
          fumigation_required?: boolean
          grade?: string | null
          id?: string
          loaded_kg?: number
          loading_approved_at?: string | null
          loading_approved_by?: string | null
          notes?: string | null
          photos?: NonNullable<Json>
          planned_kg?: number
          port_of_discharge?: string | null
          port_of_loading?: string | null
          quality_approved?: boolean
          quality_approved_by?: string | null
          seal_number?: string | null
          shipment_number: string
          shipping_line?: string | null
          status?: Database["public"]["Enums"]["v3_shipment_status"]
          updated_at?: string
          vessel_name?: string | null
          voyage_number?: string | null
        }
        Update: {
          bags?: number
          booking_reference?: string | null
          coffee_type?: string | null
          container_number?: string | null
          container_tare_kg?: number | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          customs_cleared_at?: string | null
          customs_reference?: string | null
          customs_status?: string | null
          cutoff_date?: string | null
          destination_country?: string | null
          eta?: string | null
          etd?: string | null
          fumigation_required?: boolean
          grade?: string | null
          id?: string
          loaded_kg?: number
          loading_approved_at?: string | null
          loading_approved_by?: string | null
          notes?: string | null
          photos?: NonNullable<Json>
          planned_kg?: number
          port_of_discharge?: string | null
          port_of_loading?: string | null
          quality_approved?: boolean
          quality_approved_by?: string | null
          seal_number?: string | null
          shipment_number?: string
          shipping_line?: string | null
          status?: Database["public"]["Enums"]["v3_shipment_status"]
          updated_at?: string
          vessel_name?: string | null
          voyage_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "v3_export_shipments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "v3_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_float_transactions: {
        Row: {
          amount: number
          balance_after: number | null
          branch_id: string
          created_at: string
          created_by: string | null
          direction: string
          id: string
          note: string | null
          payment_id: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after?: number | null
          branch_id: string
          created_at?: string
          created_by?: string | null
          direction: string
          id?: string
          note?: string | null
          payment_id?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          balance_after?: number | null
          branch_id?: string
          created_at?: string
          created_by?: string | null
          direction?: string
          id?: string
          note?: string | null
          payment_id?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "v3_float_transactions_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_float_transactions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "v3_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_grns: {
        Row: {
          bags: number
          branch_id: string | null
          created_at: string
          grn_number: string
          id: string
          issued_at: string
          issued_by: string | null
          net_weight: number
          printed_count: number
          receiving_id: string
          supplier_id: string | null
          total_amount: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bags?: number
          branch_id?: string | null
          created_at?: string
          grn_number: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          net_weight: number
          printed_count?: number
          receiving_id: string
          supplier_id?: string | null
          total_amount: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          bags?: number
          branch_id?: string | null
          created_at?: string
          grn_number?: string
          id?: string
          issued_at?: string
          issued_by?: string | null
          net_weight?: number
          printed_count?: number
          receiving_id?: string
          supplier_id?: string | null
          total_amount?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "v3_grns_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_grns_receiving_id_fkey"
            columns: ["receiving_id"]
            isOneToOne: false
            referencedRelation: "v3_receiving_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_grns_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v3_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_payments: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          branch_id: string | null
          created_at: string
          currency: string
          failure_reason: string | null
          grn_id: string | null
          id: string
          method: string
          paid_at: string | null
          payment_number: string
          prepared_by: string | null
          status: Database["public"]["Enums"]["v3_payment_status"]
          supplier_id: string | null
          transaction_reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          grn_id?: string | null
          id?: string
          method?: string
          paid_at?: string | null
          payment_number: string
          prepared_by?: string | null
          status?: Database["public"]["Enums"]["v3_payment_status"]
          supplier_id?: string | null
          transaction_reference?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          branch_id?: string | null
          created_at?: string
          currency?: string
          failure_reason?: string | null
          grn_id?: string | null
          id?: string
          method?: string
          paid_at?: string | null
          payment_number?: string
          prepared_by?: string | null
          status?: Database["public"]["Enums"]["v3_payment_status"]
          supplier_id?: string | null
          transaction_reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "v3_payments_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_payments_grn_id_fkey"
            columns: ["grn_id"]
            isOneToOne: true
            referencedRelation: "v3_grns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v3_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_production_runs: {
        Row: {
          approved_by: string | null
          batch_id: string | null
          confirmed_input_kg: number | null
          created_at: string
          created_by: string | null
          downtime_minutes: number | null
          ended_at: string | null
          id: string
          input_kg: number
          machine: string | null
          moisture_loss_kg: number | null
          operator_id: string | null
          output_black_kg: number | null
          output_dust_kg: number | null
          output_exportable_kg: number | null
          output_husks_kg: number | null
          output_pods_kg: number | null
          output_triage_kg: number | null
          processing_method: string | null
          run_number: string
          started_at: string | null
          status: string
          updated_at: string
          variance_investigation: string | null
          variance_kg: number | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          batch_id?: string | null
          confirmed_input_kg?: number | null
          created_at?: string
          created_by?: string | null
          downtime_minutes?: number | null
          ended_at?: string | null
          id?: string
          input_kg?: number
          machine?: string | null
          moisture_loss_kg?: number | null
          operator_id?: string | null
          output_black_kg?: number | null
          output_dust_kg?: number | null
          output_exportable_kg?: number | null
          output_husks_kg?: number | null
          output_pods_kg?: number | null
          output_triage_kg?: number | null
          processing_method?: string | null
          run_number: string
          started_at?: string | null
          status?: string
          updated_at?: string
          variance_investigation?: string | null
          variance_kg?: number | null
        }
        Update: {
          approved_by?: string | null
          batch_id?: string | null
          confirmed_input_kg?: number | null
          created_at?: string
          created_by?: string | null
          downtime_minutes?: number | null
          ended_at?: string | null
          id?: string
          input_kg?: number
          machine?: string | null
          moisture_loss_kg?: number | null
          operator_id?: string | null
          output_black_kg?: number | null
          output_dust_kg?: number | null
          output_exportable_kg?: number | null
          output_husks_kg?: number | null
          output_pods_kg?: number | null
          output_triage_kg?: number | null
          processing_method?: string | null
          run_number?: string
          started_at?: string | null
          status?: string
          updated_at?: string
          variance_investigation?: string | null
          variance_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "v3_production_runs_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "v3_stock_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_quality_analyses: {
        Row: {
          analysed_by: string | null
          approved_at: string | null
          approved_by: string | null
          coffee_type: string | null
          created_at: string
          cup_notes: string | null
          cup_score: number | null
          defect_black: number | null
          defect_broken: number | null
          defect_husks: number | null
          defect_immature: number | null
          defect_insect: number | null
          defect_pods: number | null
          defect_stones: number | null
          defect_triage: number | null
          failures: NonNullable<Json>
          foreign_matter: number | null
          grade: string | null
          id: string
          moisture: number | null
          outturn: number | null
          passed: boolean | null
          price_adjustment: number | null
          receiving_id: string
          recommendation: string | null
          retest_of: string | null
          retest_reason: string | null
          retest_requested: boolean
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sample_code: string
          sample_weight: number | null
          screen_retention: number | null
          screen_size: string | null
          stage: string
          status: string
          submitted: boolean
          submitted_at: string | null
          total_defects: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          analysed_by?: string | null
          approved_at?: string | null
          approved_by?: string | null
          coffee_type?: string | null
          created_at?: string
          cup_notes?: string | null
          cup_score?: number | null
          defect_black?: number | null
          defect_broken?: number | null
          defect_husks?: number | null
          defect_immature?: number | null
          defect_insect?: number | null
          defect_pods?: number | null
          defect_stones?: number | null
          defect_triage?: number | null
          failures?: NonNullable<Json>
          foreign_matter?: number | null
          grade?: string | null
          id?: string
          moisture?: number | null
          outturn?: number | null
          passed?: boolean | null
          price_adjustment?: number | null
          receiving_id: string
          recommendation?: string | null
          retest_of?: string | null
          retest_reason?: string | null
          retest_requested?: boolean
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_code: string
          sample_weight?: number | null
          screen_retention?: number | null
          screen_size?: string | null
          stage?: string
          status?: string
          submitted?: boolean
          submitted_at?: string | null
          total_defects?: number | null
          updated_at?: string
        }
        Update: {
          analysed_by?: string | null
          approved_at?: string | null
          approved_by?: string | null
          coffee_type?: string | null
          created_at?: string
          cup_notes?: string | null
          cup_score?: number | null
          defect_black?: number | null
          defect_broken?: number | null
          defect_husks?: number | null
          defect_immature?: number | null
          defect_insect?: number | null
          defect_pods?: number | null
          defect_stones?: number | null
          defect_triage?: number | null
          failures?: NonNullable<Json>
          foreign_matter?: number | null
          grade?: string | null
          id?: string
          moisture?: number | null
          outturn?: number | null
          passed?: boolean | null
          price_adjustment?: number | null
          receiving_id?: string
          recommendation?: string | null
          retest_of?: string | null
          retest_reason?: string | null
          retest_requested?: boolean
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_code?: string
          sample_weight?: number | null
          screen_retention?: number | null
          screen_size?: string | null
          stage?: string
          status?: string
          submitted?: boolean
          submitted_at?: string | null
          total_defects?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "v3_quality_analyses_receiving_id_fkey"
            columns: ["receiving_id"]
            isOneToOne: false
            referencedRelation: "v3_receiving_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_quality_analyses_retest_of_fkey"
            columns: ["retest_of"]
            isOneToOne: false
            referencedRelation: "v3_quality_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_quality_standards: {
        Row: {
          active: boolean
          coffee_type: string
          created_at: string
          defect_penalty_per_point: number
          grade_a_max_defects: number
          grade_b_max_defects: number
          id: string
          max_foreign_matter: number
          max_moisture: number
          max_total_defects: number
          min_cup_score: number | null
          min_outturn: number
          min_screen_retention: number | null
          moisture_penalty_per_point: number
          notes: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          coffee_type: string
          created_at?: string
          defect_penalty_per_point?: number
          grade_a_max_defects?: number
          grade_b_max_defects?: number
          id?: string
          max_foreign_matter?: number
          max_moisture?: number
          max_total_defects?: number
          min_cup_score?: number | null
          min_outturn?: number
          min_screen_retention?: number | null
          moisture_penalty_per_point?: number
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          coffee_type?: string
          created_at?: string
          defect_penalty_per_point?: number
          grade_a_max_defects?: number
          grade_b_max_defects?: number
          id?: string
          max_foreign_matter?: number
          max_moisture?: number
          max_total_defects?: number
          min_cup_score?: number | null
          min_outturn?: number
          min_screen_retention?: number | null
          moisture_penalty_per_point?: number
          notes?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      v3_receiving_records: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          bags: number
          branch_id: string | null
          client_id: string | null
          coffee_type: string
          created_at: string
          created_by: string | null
          driver_name: string | null
          final_price: number | null
          gross_weight: number | null
          id: string
          manual_weight_reason: string | null
          net_weight: number | null
          override_reason: string | null
          packaging_type: string | null
          photos: NonNullable<Json>
          price_adjustments: number | null
          processing_type: string | null
          receiving_number: string
          reference_price: number | null
          rejection_reason: string | null
          sample_code: string
          scale_device: string | null
          status: Database["public"]["Enums"]["v3_receiving_status"]
          supplier_id: string | null
          synced_at: string | null
          tare_weight: number | null
          total_amount: number | null
          updated_at: string
          vehicle: string | null
          weight_confirmed_at: string | null
          weight_confirmed_by: string | null
          workflow: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          bags?: number
          branch_id?: string | null
          client_id?: string | null
          coffee_type: string
          created_at?: string
          created_by?: string | null
          driver_name?: string | null
          final_price?: number | null
          gross_weight?: number | null
          id?: string
          manual_weight_reason?: string | null
          net_weight?: number | null
          override_reason?: string | null
          packaging_type?: string | null
          photos?: NonNullable<Json>
          price_adjustments?: number | null
          processing_type?: string | null
          receiving_number: string
          reference_price?: number | null
          rejection_reason?: string | null
          sample_code: string
          scale_device?: string | null
          status?: Database["public"]["Enums"]["v3_receiving_status"]
          supplier_id?: string | null
          synced_at?: string | null
          tare_weight?: number | null
          total_amount?: number | null
          updated_at?: string
          vehicle?: string | null
          weight_confirmed_at?: string | null
          weight_confirmed_by?: string | null
          workflow?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          bags?: number
          branch_id?: string | null
          client_id?: string | null
          coffee_type?: string
          created_at?: string
          created_by?: string | null
          driver_name?: string | null
          final_price?: number | null
          gross_weight?: number | null
          id?: string
          manual_weight_reason?: string | null
          net_weight?: number | null
          override_reason?: string | null
          packaging_type?: string | null
          photos?: NonNullable<Json>
          price_adjustments?: number | null
          processing_type?: string | null
          receiving_number?: string
          reference_price?: number | null
          rejection_reason?: string | null
          sample_code?: string
          scale_device?: string | null
          status?: Database["public"]["Enums"]["v3_receiving_status"]
          supplier_id?: string | null
          synced_at?: string | null
          tare_weight?: number | null
          total_amount?: number | null
          updated_at?: string
          vehicle?: string | null
          weight_confirmed_at?: string | null
          weight_confirmed_by?: string | null
          workflow?: string
        }
        Relationships: [
          {
            foreignKeyName: "v3_receiving_records_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_receiving_records_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "v3_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_reference_prices: {
        Row: {
          bonus_rules: NonNullable<Json>
          coffee_type: string
          created_at: string
          currency: string
          grade: string | null
          id: string
          penalty_rules: NonNullable<Json>
          price_date: string
          reference_price: number
          set_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bonus_rules?: NonNullable<Json>
          coffee_type: string
          created_at?: string
          currency?: string
          grade?: string | null
          id?: string
          penalty_rules?: NonNullable<Json>
          price_date?: string
          reference_price: number
          set_by?: string | null
          updated_at?: string
        }
        Update: {
          bonus_rules?: NonNullable<Json>
          coffee_type?: string
          created_at?: string
          currency?: string
          grade?: string | null
          id?: string
          penalty_rules?: NonNullable<Json>
          price_date?: string
          reference_price?: number
          set_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      v3_stock_batches: {
        Row: {
          available_kilograms: number
          average_cost: number | null
          bags: number
          batch_number: string
          branch_id: string | null
          coffee_type: string
          created_at: string
          created_by: string | null
          grade: string | null
          id: string
          kilograms: number
          source_receiving_ids: NonNullable<Json>
          state: Database["public"]["Enums"]["v3_stock_state"]
          updated_at: string
          warehouse: string | null
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          available_kilograms?: number
          average_cost?: number | null
          bags?: number
          batch_number: string
          branch_id?: string | null
          coffee_type: string
          created_at?: string
          created_by?: string | null
          grade?: string | null
          id?: string
          kilograms?: number
          source_receiving_ids?: NonNullable<Json>
          state?: Database["public"]["Enums"]["v3_stock_state"]
          updated_at?: string
          warehouse?: string | null
          zone?: string | null
        }
        Update: {
          available_kilograms?: number
          average_cost?: number | null
          bags?: number
          batch_number?: string
          branch_id?: string | null
          coffee_type?: string
          created_at?: string
          created_by?: string | null
          grade?: string | null
          id?: string
          kilograms?: number
          source_receiving_ids?: NonNullable<Json>
          state?: Database["public"]["Enums"]["v3_stock_state"]
          updated_at?: string
          warehouse?: string | null
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "v3_stock_batches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_suppliers: {
        Row: {
          active: boolean
          bank_details: string | null
          branch_id: string | null
          code: string
          created_at: string
          created_by: string | null
          district: string | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          name: string
          national_id: string | null
          phone: string | null
          tin: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bank_details?: string | null
          branch_id?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          district?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          name: string
          national_id?: string | null
          phone?: string | null
          tin?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          bank_details?: string | null
          branch_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          district?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          name?: string
          national_id?: string | null
          phone?: string | null
          tin?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "v3_suppliers_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_transfers: {
        Row: {
          approved_by: string | null
          arrival_weight: number | null
          arrived_at: string | null
          bags: number
          batch_id: string | null
          created_at: string
          created_by: string | null
          dispatch_weight: number | null
          dispatched_at: string | null
          driver_name: string | null
          driver_user_id: string | null
          from_branch_id: string | null
          id: string
          notes: string | null
          photos: NonNullable<Json>
          received_by: string | null
          seal_intact: boolean | null
          seal_number: string | null
          status: Database["public"]["Enums"]["v3_transfer_status"]
          to_branch_id: string | null
          transfer_number: string
          updated_at: string
          variance_kg: number | null
          vehicle: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          arrival_weight?: number | null
          arrived_at?: string | null
          bags?: number
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          dispatch_weight?: number | null
          dispatched_at?: string | null
          driver_name?: string | null
          driver_user_id?: string | null
          from_branch_id?: string | null
          id?: string
          notes?: string | null
          photos?: NonNullable<Json>
          received_by?: string | null
          seal_intact?: boolean | null
          seal_number?: string | null
          status?: Database["public"]["Enums"]["v3_transfer_status"]
          to_branch_id?: string | null
          transfer_number: string
          updated_at?: string
          variance_kg?: number | null
          vehicle?: string | null
        }
        Update: {
          approved_by?: string | null
          arrival_weight?: number | null
          arrived_at?: string | null
          bags?: number
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          dispatch_weight?: number | null
          dispatched_at?: string | null
          driver_name?: string | null
          driver_user_id?: string | null
          from_branch_id?: string | null
          id?: string
          notes?: string | null
          photos?: NonNullable<Json>
          received_by?: string | null
          seal_intact?: boolean | null
          seal_number?: string | null
          status?: Database["public"]["Enums"]["v3_transfer_status"]
          to_branch_id?: string | null
          transfer_number?: string
          updated_at?: string
          variance_kg?: number | null
          vehicle?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "v3_transfers_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "v3_stock_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_transfers_from_branch_id_fkey"
            columns: ["from_branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "v3_transfers_to_branch_id_fkey"
            columns: ["to_branch_id"]
            isOneToOne: false
            referencedRelation: "v3_branches"
            referencedColumns: ["id"]
          },
        ]
      }
      v3_user_roles: {
        Row: {
          branch_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          role: Database["public"]["Enums"]["v3_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["v3_role"]
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["v3_role"]
          user_id?: string
        }
        Relationships: []
      }
      vault_reset_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          used: boolean
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          used?: boolean
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          used?: boolean
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vehicle_trips: {
        Row: {
          arrival_time: string | null
          cargo_description: string | null
          cargo_weight_kg: number | null
          created_at: string
          delay_minutes: number | null
          delay_reason: string | null
          departure_time: string | null
          destination: string
          driver_name: string
          fuel_cost: number | null
          id: string
          notes: string | null
          origin: string
          route: string
          status: string
          vehicle_name: string
        }
        ComputedFields: never
        Insert: {
          arrival_time?: string | null
          cargo_description?: string | null
          cargo_weight_kg?: number | null
          created_at?: string
          delay_minutes?: number | null
          delay_reason?: string | null
          departure_time?: string | null
          destination: string
          driver_name: string
          fuel_cost?: number | null
          id?: string
          notes?: string | null
          origin: string
          route: string
          status?: string
          vehicle_name: string
        }
        Update: {
          arrival_time?: string | null
          cargo_description?: string | null
          cargo_weight_kg?: number | null
          created_at?: string
          delay_minutes?: number | null
          delay_reason?: string | null
          departure_time?: string | null
          destination?: string
          driver_name?: string
          fuel_cost?: number | null
          id?: string
          notes?: string | null
          origin?: string
          route?: string
          status?: string
          vehicle_name?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          created_at: string | null
          current_load: string | null
          driver_name: string
          driver_phone: string | null
          eta: string | null
          id: string
          last_location: string | null
          load_capacity_bags: number | null
          name: string
          route: string
          status: string
          updated_at: string | null
          vehicle_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          current_load?: string | null
          driver_name: string
          driver_phone?: string | null
          eta?: string | null
          id?: string
          last_location?: string | null
          load_capacity_bags?: number | null
          name: string
          route: string
          status?: string
          updated_at?: string | null
          vehicle_type: string
        }
        Update: {
          created_at?: string | null
          current_load?: string | null
          driver_name?: string
          driver_phone?: string | null
          eta?: string | null
          id?: string
          last_location?: string | null
          load_capacity_bags?: number | null
          name?: string
          route?: string
          status?: string
          updated_at?: string | null
          vehicle_type?: string
        }
        Relationships: []
      }
      verification_audit_logs: {
        Row: {
          action: string
          admin_email: string
          admin_user: string | null
          code: string
          details: Json | null
          id: string
          timestamp: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email: string
          admin_user?: string | null
          code: string
          details?: Json | null
          id?: string
          timestamp?: string | null
        }
        Update: {
          action?: string
          admin_email?: string
          admin_user?: string | null
          code?: string
          details?: Json | null
          id?: string
          timestamp?: string | null
        }
        Relationships: []
      }
      verification_codes: {
        Row: {
          attempts: number | null
          code: string
          created_at: string | null
          email: string
          expires_at: string
          id: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          code: string
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          phone: string
        }
        Update: {
          attempts?: number | null
          code?: string
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          phone?: string
        }
        Relationships: []
      }
      verifications: {
        Row: {
          access_pin_hash: string | null
          code: string
          created_at: string | null
          created_by: string | null
          department: string | null
          employee_no: string | null
          file_url: string | null
          id: string
          issued_at: string
          issued_to_name: string
          meta: Json | null
          photo_url: string | null
          position: string | null
          reference_no: string | null
          revoked_reason: string | null
          status: string
          subtype: string
          type: string
          updated_at: string | null
          valid_until: string | null
          workstation: string | null
        }
        ComputedFields: never
        Insert: {
          access_pin_hash?: string | null
          code: string
          created_at?: string | null
          created_by?: string | null
          department?: string | null
          employee_no?: string | null
          file_url?: string | null
          id?: string
          issued_at?: string
          issued_to_name: string
          meta?: Json | null
          photo_url?: string | null
          position?: string | null
          reference_no?: string | null
          revoked_reason?: string | null
          status?: string
          subtype: string
          type: string
          updated_at?: string | null
          valid_until?: string | null
          workstation?: string | null
        }
        Update: {
          access_pin_hash?: string | null
          code?: string
          created_at?: string | null
          created_by?: string | null
          department?: string | null
          employee_no?: string | null
          file_url?: string | null
          id?: string
          issued_at?: string
          issued_to_name?: string
          meta?: Json | null
          photo_url?: string | null
          position?: string | null
          reference_no?: string | null
          revoked_reason?: string | null
          status?: string
          subtype?: string
          type?: string
          updated_at?: string | null
          valid_until?: string | null
          workstation?: string | null
        }
        Relationships: []
      }
      wallet_vault_pins: {
        Row: {
          created_at: string
          failed_attempts: number
          last_unlocked_at: string | null
          locked_until: string | null
          pin_hash: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          failed_attempts?: number
          last_unlocked_at?: string | null
          locked_until?: string | null
          pin_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          failed_attempts?: number
          last_unlocked_at?: string | null
          locked_until?: string | null
          pin_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      warehouse_quality_monitoring: {
        Row: {
          batch_number: string
          created_at: string | null
          current_moisture: number
          humidity: number | null
          id: string
          mold_risk: string
          monitored_by: string
          remarks: string | null
          storage_date: string
          temperature: number | null
          weight_loss_estimate: number | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          created_at?: string | null
          current_moisture: number
          humidity?: number | null
          id?: string
          mold_risk?: string
          monitored_by: string
          remarks?: string | null
          storage_date?: string
          temperature?: number | null
          weight_loss_estimate?: number | null
        }
        Update: {
          batch_number?: string
          created_at?: string | null
          current_moisture?: number
          humidity?: number | null
          id?: string
          mold_risk?: string
          monitored_by?: string
          remarks?: string | null
          storage_date?: string
          temperature?: number | null
          weight_loss_estimate?: number | null
        }
        Relationships: []
      }
      warehouses: {
        Row: {
          capacity_bags: number
          created_at: string | null
          current_bags: number | null
          id: string
          location: string
          status: string
          updated_at: string | null
          utilization_percentage: number | null
        }
        ComputedFields: never
        Insert: {
          capacity_bags: number
          created_at?: string | null
          current_bags?: number | null
          id?: string
          location: string
          status?: string
          updated_at?: string | null
          utilization_percentage?: never
        }
        Update: {
          capacity_bags?: number
          created_at?: string | null
          current_bags?: number | null
          id?: string
          location?: string
          status?: string
          updated_at?: string | null
          utilization_percentage?: never
        }
        Relationships: []
      }
      weekly_allowances: {
        Row: {
          amount_requested: number | null
          balance_available: number | null
          created_at: string | null
          days_attended: number | null
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          total_eligible_amount: number | null
          updated_at: string | null
          week_end_date: string
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          amount_requested?: number | null
          balance_available?: number | null
          created_at?: string | null
          days_attended?: number | null
          employee_email: string
          employee_id: string
          employee_name: string
          id?: string
          total_eligible_amount?: number | null
          updated_at?: string | null
          week_end_date: string
          week_start_date: string
        }
        Update: {
          amount_requested?: number | null
          balance_available?: number | null
          created_at?: string | null
          days_attended?: number | null
          employee_email?: string
          employee_id?: string
          employee_name?: string
          id?: string
          total_eligible_amount?: number | null
          updated_at?: string | null
          week_end_date?: string
          week_start_date?: string
        }
        Relationships: []
      }
      weekly_performance_deliveries: {
        Row: {
          created_at: string
          employee_id: string | null
          error: string | null
          id: string
          recipient_email: string
          recipient_key: string
          score: number | null
          snapshot: NonNullable<Json>
          status: string
          updated_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id?: string | null
          error?: string | null
          id?: string
          recipient_email: string
          recipient_key: string
          score?: number | null
          snapshot: NonNullable<Json>
          status?: string
          updated_at?: string
          week_start: string
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          error?: string | null
          id?: string
          recipient_email?: string
          recipient_key?: string
          score?: number | null
          snapshot?: NonNullable<Json>
          status?: string
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_performance_deliveries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_performance_deliveries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_performance_deliveries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_payroll_view"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_reports: {
        Row: {
          created_at: string | null
          facilitation_used: number | null
          id: string
          management_issues: string | null
          submitted_at: string | null
          submitted_by: string
          total_farmers_visited: number
          total_kgs_sourced: number
          total_rejected_coffee: number | null
          week_end_date: string
          week_start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          facilitation_used?: number | null
          id?: string
          management_issues?: string | null
          submitted_at?: string | null
          submitted_by: string
          total_farmers_visited?: number
          total_kgs_sourced?: number
          total_rejected_coffee?: number | null
          week_end_date: string
          week_start_date: string
        }
        Update: {
          created_at?: string | null
          facilitation_used?: number | null
          id?: string
          management_issues?: string | null
          submitted_at?: string | null
          submitted_by?: string
          total_farmers_visited?: number
          total_kgs_sourced?: number
          total_rejected_coffee?: number | null
          week_end_date?: string
          week_start_date?: string
        }
        Relationships: []
      }
      weighbridge_scan_sessions: {
        Row: {
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          report_context: Json | null
          session_code: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          report_context?: Json | null
          session_code?: string
          status?: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          report_context?: Json | null
          session_code?: string
          status?: string
        }
        Relationships: []
      }
      weighbridge_scanned_tickets: {
        Row: {
          id: string
          photo_url: string | null
          qr_data: string
          scanned_at: string | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          photo_url?: string | null
          qr_data: string
          scanned_at?: string | null
          session_id: string
        }
        Update: {
          id?: string
          photo_url?: string | null
          qr_data?: string
          scanned_at?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "weighbridge_scanned_tickets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "weighbridge_scan_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_approval_logs: {
        Row: {
          action: string
          approver_email: string
          created_at: string | null
          details: Json | null
          id: string
          ip_address: string | null
          user_agent: string | null
          verification_method: string | null
          withdrawal_request_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          approver_email: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          verification_method?: string | null
          withdrawal_request_id: string
        }
        Update: {
          action?: string
          approver_email?: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          verification_method?: string | null
          withdrawal_request_id?: string
        }
        Relationships: []
      }
      withdrawal_request_otps: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          employee_email: string
          expires_at: string
          id: string
          phone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          employee_email: string
          expires_at: string
          id?: string
          phone: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          employee_email?: string
          expires_at?: string
          id?: string
          phone?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawal_verification_codes: {
        Row: {
          approver_email: string
          approver_phone: string
          attempts: number | null
          code_expires_at: string
          created_at: string | null
          id: string
          max_attempts: number | null
          verification_code: string
          verified: boolean | null
          verified_at: string | null
          withdrawal_request_id: string
        }
        ComputedFields: never
        Insert: {
          approver_email: string
          approver_phone: string
          attempts?: number | null
          code_expires_at: string
          created_at?: string | null
          id?: string
          max_attempts?: number | null
          verification_code: string
          verified?: boolean | null
          verified_at?: string | null
          withdrawal_request_id: string
        }
        Update: {
          approver_email?: string
          approver_phone?: string
          attempts?: number | null
          code_expires_at?: string
          created_at?: string | null
          id?: string
          max_attempts?: number | null
          verification_code?: string
          verified?: boolean | null
          verified_at?: string | null
          withdrawal_request_id?: string
        }
        Relationships: []
      }
      workflow_steps: {
        Row: {
          action: string
          comments: string | null
          created_at: string
          from_department: string
          id: string
          payment_id: string
          processed_by: string
          quality_assessment_id: string | null
          reason: string | null
          status: string
          timestamp: string
          to_department: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          comments?: string | null
          created_at?: string
          from_department: string
          id?: string
          payment_id: string
          processed_by: string
          quality_assessment_id?: string | null
          reason?: string | null
          status?: string
          timestamp?: string
          to_department: string
          updated_at?: string
        }
        Update: {
          action?: string
          comments?: string | null
          created_at?: string
          from_department?: string
          id?: string
          payment_id?: string
          processed_by?: string
          quality_assessment_id?: string | null
          reason?: string | null
          status?: string
          timestamp?: string
          to_department?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      chat_conversation_names: {
        Row: {
          avatar_url: string | null
          conversation_id: string | null
          display_name: string | null
          email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversation_list_view"
            referencedColumns: ["conversation_id"]
          },
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_list_view: {
        Row: {
          conversation_id: string | null
          conversation_name: string | null
          created_at: string | null
          created_by: string | null
          last_message: string | null
          last_message_at: string | null
          last_message_type: string | null
          last_sender_id: string | null
          participant_avatar_url: string | null
          participant_email: string | null
          participant_name: string | null
          participant_user_id: string | null
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      daily_finance_summary: {
        Row: {
          date: string | null
          expenses: number | null
          income: number | null
          net_cash: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      department_requisitions: {
        Row: {
          amount_paid: number | null
          amount_pending: number | null
          department: string | null
          month: string | null
          paid_requests: number | null
          total_amount: number | null
          total_requests: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      employees_payroll_safe: {
        Row: {
          account_number: string | null
          auth_user_id: string | null
          bank_name: string | null
          bank_phone: string | null
          created_at: string | null
          department: string | null
          disabled: boolean | null
          email: string | null
          employee_id: string | null
          id: string | null
          name: string | null
          nssf_number: string | null
          phone: string | null
          role: string | null
          salary: number | null
          status: string | null
          tin_number: string | null
          updated_at: string | null
          wallet_locked_amount: number | null
          wallet_locked_at: string | null
          wallet_locked_reason: string | null
        }
        ComputedFields: never
        Insert: {
          account_number?: string | null
          auth_user_id?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          created_at?: string | null
          department?: string | null
          disabled?: boolean | null
          email?: string | null
          employee_id?: string | null
          id?: string | null
          name?: string | null
          nssf_number?: string | null
          phone?: string | null
          role?: string | null
          salary?: number | null
          status?: string | null
          tin_number?: string | null
          updated_at?: string | null
          wallet_locked_amount?: number | null
          wallet_locked_at?: string | null
          wallet_locked_reason?: string | null
        }
        Update: {
          account_number?: string | null
          auth_user_id?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          created_at?: string | null
          department?: string | null
          disabled?: boolean | null
          email?: string | null
          employee_id?: string | null
          id?: string | null
          name?: string | null
          nssf_number?: string | null
          phone?: string | null
          role?: string | null
          salary?: number | null
          status?: string | null
          tin_number?: string | null
          updated_at?: string | null
          wallet_locked_amount?: number | null
          wallet_locked_at?: string | null
          wallet_locked_reason?: string | null
        }
        Relationships: []
      }
      employees_payroll_view: {
        Row: {
          account_number: string | null
          auth_user_id: string | null
          bank_name: string | null
          bank_phone: string | null
          department: string | null
          email: string | null
          employee_id: string | null
          id: string | null
          join_date: string | null
          name: string | null
          phone: string | null
          position: string | null
          salary: number | null
          status: string | null
          wallet_locked_amount: number | null
        }
        ComputedFields: never
        Insert: {
          account_number?: string | null
          auth_user_id?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          department?: string | null
          email?: string | null
          employee_id?: string | null
          id?: string | null
          join_date?: string | null
          name?: string | null
          phone?: string | null
          position?: string | null
          salary?: number | null
          status?: string | null
          wallet_locked_amount?: number | null
        }
        Update: {
          account_number?: string | null
          auth_user_id?: string | null
          bank_name?: string | null
          bank_phone?: string | null
          department?: string | null
          email?: string | null
          employee_id?: string | null
          id?: string | null
          join_date?: string | null
          name?: string | null
          phone?: string | null
          position?: string | null
          salary?: number | null
          status?: string | null
          wallet_locked_amount?: number | null
        }
        Relationships: []
      }
      finance_requisitions_dashboard: {
        Row: {
          amount: number | null
          created_at: string | null
          department: string | null
          id: string | null
          original_requester_name: string | null
          payment_processed: boolean | null
          priority_status: string | null
          requisition_number: string | null
          stamp_received_date: string | null
          stamp_reference_number: string | null
          status: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string | null
          department?: string | null
          id?: string | null
          original_requester_name?: string | null
          payment_processed?: boolean | null
          priority_status?: never
          requisition_number?: string | null
          stamp_received_date?: string | null
          stamp_reference_number?: string | null
          status?: string | null
          title?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string | null
          department?: string | null
          id?: string | null
          original_requester_name?: string | null
          payment_processed?: boolean | null
          priority_status?: never
          requisition_number?: string | null
          stamp_received_date?: string | null
          stamp_reference_number?: string | null
          status?: string | null
          title?: string | null
        }
        Relationships: []
      }
      loyalty_award_events: {
        Row: {
          activity_type: string | null
          amount: number | null
          created_at: string | null
          form_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      monthly_payment_summary: {
        Row: {
          average_payment: number | null
          month: string | null
          total_amount: number | null
          total_payments: number | null
          unique_suppliers: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      pending_payments_aging: {
        Row: {
          aging_bucket: string | null
          assessed_at: string | null
          days_since_assessment: number | null
          lot_id: string | null
          supplier_code: string | null
          supplier_name: string | null
          total_amount_ugx: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      requisition_statistics: {
        Row: {
          awaiting_payment: number | null
          month: string | null
          payment_completed: number | null
          pending_amount: number | null
          pending_payment: number | null
          processed_amount: number | null
          rejected: number | null
          total_amount: number | null
          total_requisitions: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      supplier_balances: {
        Row: {
          balance: number | null
          id: string | null
          name: string | null
          total_paid: number | null
          total_payable: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      supplier_payments_report: {
        Row: {
          advance_recovered_ugx: number | null
          amount_paid_ugx: number | null
          batch_number: string | null
          coffee_type: string | null
          created_at: string | null
          gross_payable_ugx: number | null
          id: string | null
          lot_id: string | null
          lot_quantity: number | null
          lot_total_amount: number | null
          notes: string | null
          payment_date: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          reference: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["payment_status"] | null
          supplier_code: string | null
          supplier_id: string | null
          supplier_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "supplier_payments_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "finance_coffee_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "pending_payments_aging"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      system_red_flag_candidates: {
        Row: {
          department: string | null
          details: Json | null
          fingerprint: string | null
          review_path: string | null
          rule_key: string | null
          severity: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      wallet_statement_entries: {
        Row: {
          amount: number | null
          created_at: string | null
          entry_type: string | null
          id: string | null
          is_hidden: boolean | null
          metadata: Json | null
          reference: string | null
          source_category: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          admin_approved: boolean | null
          admin_approved_1: boolean | null
          admin_approved_1_at: string | null
          admin_approved_1_by: string | null
          admin_approved_2: boolean | null
          admin_approved_2_at: string | null
          admin_approved_2_by: string | null
          admin_approved_3: boolean | null
          admin_approved_3_at: string | null
          admin_approved_3_by: string | null
          admin_final_approval: boolean | null
          admin_final_approval_at: string | null
          admin_final_approval_by: string | null
          amount: number | null
          approved_at: string | null
          approved_by: string | null
          channel: string | null
          created_at: string | null
          disbursement_account_name: string | null
          disbursement_account_number: string | null
          disbursement_bank_name: string | null
          disbursement_method: string | null
          disbursement_phone: string | null
          finance_approved_at: string | null
          finance_approved_by: string | null
          finance_review_at: string | null
          finance_review_by: string | null
          finance_reviewed: boolean | null
          id: string | null
          payment_channel: string | null
          payout_attempted_at: string | null
          payout_error: string | null
          payout_ref: string | null
          payout_reference: string | null
          payout_status: string | null
          phone_number: string | null
          reason: string | null
          rejection_reason: string | null
          request_ref: string | null
          request_type: string | null
          requested_by: string | null
          requester_email: string | null
          requester_name: string | null
          requires_three_approvals: boolean | null
          status: string | null
          updated_at: string | null
          user_id: string | null
          wallet_balance_at_approval: number | null
          wallet_balance_verified: boolean | null
        }
        ComputedFields: never
        Insert: {
          admin_approved?: boolean | null
          admin_approved_1?: boolean | null
          admin_approved_1_at?: string | null
          admin_approved_1_by?: string | null
          admin_approved_2?: boolean | null
          admin_approved_2_at?: string | null
          admin_approved_2_by?: string | null
          admin_approved_3?: boolean | null
          admin_approved_3_at?: string | null
          admin_approved_3_by?: string | null
          admin_final_approval?: boolean | null
          admin_final_approval_at?: string | null
          admin_final_approval_by?: string | null
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          channel?: string | null
          created_at?: string | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_review_at?: string | null
          finance_review_by?: string | null
          finance_reviewed?: boolean | null
          id?: string | null
          payment_channel?: string | null
          payout_attempted_at?: string | null
          payout_error?: string | null
          payout_ref?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          phone_number?: string | null
          reason?: string | null
          rejection_reason?: string | null
          request_ref?: string | null
          request_type?: string | null
          requested_by?: string | null
          requester_email?: string | null
          requester_name?: string | null
          requires_three_approvals?: boolean | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
          wallet_balance_at_approval?: number | null
          wallet_balance_verified?: boolean | null
        }
        Update: {
          admin_approved?: boolean | null
          admin_approved_1?: boolean | null
          admin_approved_1_at?: string | null
          admin_approved_1_by?: string | null
          admin_approved_2?: boolean | null
          admin_approved_2_at?: string | null
          admin_approved_2_by?: string | null
          admin_approved_3?: boolean | null
          admin_approved_3_at?: string | null
          admin_approved_3_by?: string | null
          admin_final_approval?: boolean | null
          admin_final_approval_at?: string | null
          admin_final_approval_by?: string | null
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          channel?: string | null
          created_at?: string | null
          disbursement_account_name?: string | null
          disbursement_account_number?: string | null
          disbursement_bank_name?: string | null
          disbursement_method?: string | null
          disbursement_phone?: string | null
          finance_approved_at?: string | null
          finance_approved_by?: string | null
          finance_review_at?: string | null
          finance_review_by?: string | null
          finance_reviewed?: boolean | null
          id?: string | null
          payment_channel?: string | null
          payout_attempted_at?: string | null
          payout_error?: string | null
          payout_ref?: string | null
          payout_reference?: string | null
          payout_status?: string | null
          phone_number?: string | null
          reason?: string | null
          rejection_reason?: string | null
          request_ref?: string | null
          request_type?: string | null
          requested_by?: string | null
          requester_email?: string | null
          requester_name?: string | null
          requires_three_approvals?: boolean | null
          status?: string | null
          updated_at?: string | null
          user_id?: string | null
          wallet_balance_at_approval?: number | null
          wallet_balance_verified?: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      _grn_code_alphabet: { Args: Record<PropertyKey, never>; Returns: string }
      _grn_code_check_char: { Args: { p_body: string }; Returns: string }
      _qr_hash: { Args: { _value: string }; Returns: string }
      _qr_lookup_employee: {
        Args: { _lookup: string }
        Returns: {
          account_name: string | null
          account_number: string | null
          address: string | null
          alt_email: string | null
          alt_phone: string | null
          alternative_bank: string | null
          auth_user_id: string | null
          avatar_url: string | null
          bank_email: string | null
          bank_name: string | null
          bank_phone: string | null
          bypass_sms_verification: boolean | null
          created_at: string
          date_of_birth: string | null
          department: string
          disabled: boolean | null
          disabled_at: string | null
          disabled_reason: string | null
          district: string | null
          email: string
          emergency_contact: string | null
          employee_id: string | null
          exclude_from_salary_increment: boolean
          gender: string | null
          id: string
          is_training_account: boolean | null
          join_date: string
          last_notified_role: string | null
          marital_status: string | null
          name: string
          national_id_name: string | null
          national_id_number: string | null
          next_of_kin_name: string | null
          next_of_kin_phone: string | null
          next_of_kin_relationship: string | null
          nssf_number: string | null
          permissions: string[]
          phone: string | null
          position: string
          profile_completed: boolean | null
          role: string
          role_notification_shown_at: string | null
          salary: number
          salary_increment_excluded_at: string | null
          salary_increment_excluded_reason: string | null
          status: string
          tin_number: string | null
          training_progress: number | null
          tribe: string | null
          updated_at: string
          wallet_account_number: string
          wallet_frozen: boolean | null
          wallet_frozen_at: string | null
          wallet_frozen_by: string | null
          wallet_frozen_reason: string | null
          wallet_locked_amount: number
          wallet_locked_at: string | null
          wallet_locked_percentage: number | null
          wallet_locked_reason: string | null
        }
        SetofOptions: {
          from: "*"
          to: "employees"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      accept_loan_counter_offer: { Args: { p_loan_id: string }; Returns: Json }
      acquire_quality_outlook_lease: {
        Args: { p_token: string }
        Returns: Json
      }
      admin_create_inventory_batch: {
        Args: { p_record_ids: string[] }
        Returns: Json
      }
      admin_delete_all_system_data: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_overdraft_close: {
        Args: { p_account_id: string; p_admin_email: string }
        Returns: Json
      }
      admin_overdraft_set_limit: {
        Args: { p_account_id: string; p_admin_email: string; p_limit: number }
        Returns: Json
      }
      admin_overdraft_unfreeze: {
        Args: { p_account_id: string; p_admin_email: string }
        Returns: Json
      }
      admin_return_to_procurement: {
        Args: {
          _amount?: number
          _reason: string
          _record_id: string
          _request_title?: string
          _requested_by?: string
          _source_table: string
        }
        Returns: Json
      }
      allocate_budget_funds: {
        Args: {
          _amount: number
          _category: string
          _description: string
          _employee_id: string
          _notes: string
          _season_id: string
        }
        Returns: string
      }
      allocate_milling_remittance: {
        Args: {
          p_amount: number
          p_channel?: string
          p_collector_name: string
          p_collector_phone: string
          p_reference: string
          p_yo_reference?: string
        }
        Returns: string
      }
      apply_loyalty_arrears: { Args: { p_run_id: string }; Returns: Json }
      apply_overdraft_recovery: {
        Args: {
          p_credit_amount: number
          p_ledger_id: string
          p_source: string
          p_user_id: string
        }
        Returns: number
      }
      approve_budget_withdrawal: {
        Args: { _request_id: string }
        Returns: Json
      }
      approve_loan_and_disburse: {
        Args: {
          p_disbursed: number
          p_end_date: string
          p_expected_updated_at: string
          p_installments: Json
          p_loan_id: string
          p_next_deduction_date: string
          p_start_date: string
        }
        Returns: Json
      }
      approve_salary_run_to_finance: {
        Args: { p_run_id: string }
        Returns: Json
      }
      approve_transfer_reversal: {
        Args: { p_notes?: string; p_request_id: string }
        Returns: Json
      }
      assert_instant_withdrawal_secured: {
        Args: { p_instant_id: string; p_reference: string }
        Returns: Json
      }
      assign_reply_owner: {
        Args: { p_employee_id: string; p_kind: string; p_record_id: string }
        Returns: Json
      }
      attach_sale_to_delivery_note: {
        Args: { p_clearance_id: string; p_sale_id: string }
        Returns: Json
      }
      attach_sampling_order_grn: {
        Args: { p_code: string; p_order_id: string }
        Returns: Json
      }
      award_activity_reward: {
        Args: { activity_name: string; context?: Json; user_uuid: string }
        Returns: Json
      }
      award_activity_reward_impl: {
        Args: { activity_name: string; context?: Json; user_uuid: string }
        Returns: Json
      }
      award_all_meeting_attendance_bonuses: {
        Args: { _call_id: string }
        Returns: Json
      }
      award_approval_reward: {
        Args: { approval_role: string; request_id: string; user_uuid: string }
        Returns: Json
      }
      award_approval_reward_impl: {
        Args: { approval_role?: string; request_id?: string; user_uuid: string }
        Returns: Json
      }
      award_host_meeting_bonus: { Args: { _call_id: string }; Returns: Json }
      award_meeting_attendance_bonus: {
        Args: { _call_id: string; _interacted?: boolean }
        Returns: Json
      }
      award_per_diem_request: {
        Args: { p_id: string }
        Returns: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          award_id: string | null
          created_at: string
          created_by: string
          document_number: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id: string
          printed_at: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "per_diem_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      backfill_discretion_finance_lots: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      backfill_missing_finance_lots: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      backfill_missing_inventory_batch_sources: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      backfill_treasury_from_ledger: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      balance_check_status: { Args: Record<PropertyKey, never>; Returns: Json }
      bulk_deduct_unprocessed_sales: {
        Args: { p_coffee_type?: string }
        Returns: {
          sales_processed: number
          sales_short: number
          total_deducted: number
        }[]
      }
      calculate_daily_salary_credit: {
        Args: { employee_salary: number }
        Returns: number
      }
      can_admin_store_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_approve_finance: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_bypass_sms_verification: {
        Args: { user_email: string }
        Returns: boolean
      }
      can_insert_own_salary_advance_payment: {
        Args: {
          _advance_id: string
          _amount_paid: number
          _employee_email: string
          _status: string
        }
        Returns: boolean
      }
      can_insert_salary_advance_ledger_entry: {
        Args: {
          _amount: number
          _entry_type: string
          _metadata: Json
          _source_category: string
          _user_id: string
        }
        Returns: boolean
      }
      can_manage_employees: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_quality_assessments: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_system_red_flags: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_users: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_perform_action: { Args: { action_type: string }; Returns: boolean }
      can_process_finance: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_submit_contract_renewal_request: {
        Args: { _employee_email: string }
        Returns: boolean
      }
      can_subscribe_realtime_topic: {
        Args: { _topic: string; _uid: string }
        Returns: boolean
      }
      can_track_patricia_salary: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_track_payments: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_view_quality_postings: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      charge_balance_check: { Args: Record<PropertyKey, never>; Returns: Json }
      charge_statement_fee: {
        Args: {
          p_amount?: number
          p_kind?: string
          p_pages?: number
          p_period_from: string
          p_period_to: string
          p_user_id: string
        }
        Returns: Json
      }
      check_auth_user_exists: { Args: { user_uuid: string }; Returns: Json }
      check_unread_messages_for_sms: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      christmas_gift_action: {
        Args: {
          p_action: string
          p_award_id?: string
          p_employee_id?: string
          p_evidence?: string
          p_score?: number
        }
        Returns: Json
      }
      christmas_gift_date_open: { Args: { p_now: string }; Returns: boolean }
      claim_bonus: {
        Args: { p_bonus_id: string; p_reference?: string }
        Returns: Json
      }
      claim_loyalty_arrears_notice: {
        Args: { p_run_id: string }
        Returns: {
          accrual_ids: string[]
          amount: number
          claimed_at: string | null
          created_at: string
          email_result: Json | null
          email_state: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          items: number
          ledger_id: string
          ledger_reference: string
          period_from: string
          period_to: string
          run_id: string
          sms_result: Json | null
          sms_state: string
          updated_at: string
          wallet_user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "loyalty_arrears_receipts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_lunch_allowance_release: {
        Args: { p_batch_id: string; p_finance_email: string }
        Returns: Json
      }
      claim_settings_alerts: {
        Args: Record<PropertyKey, never>
        Returns: unknown[]
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_treasury_alert_notifications: {
        Args: { p_limit?: number }
        Returns: {
          account_code: string | null
          alert_type: string
          amount_required: number | null
          balance_at_alert: number | null
          created_at: string
          id: string
          message: string
          metadata: NonNullable<Json>
          notification_attempts: number
          notification_claimed_at: string | null
          notification_last_error: string | null
          notified_at: string | null
          reference: string | null
          resolved_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "treasury_alerts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      cleanup_expired_email_verification_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_login_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_print_jobs: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_verification_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_inactive_sessions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_old_price_calculations: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_grn_referral: {
        Args: { p_batch: string; p_lot_id?: string; p_payer_email?: string }
        Returns: Json
      }
      confirm_cash_transaction: {
        Args: {
          p_approval_role: string
          p_confirmed_by: string
          p_transaction_id: string
        }
        Returns: Json
      }
      confirm_clearance_procurement: {
        Args: {
          p_basis: string
          p_clearance_id: string
          p_contract_id?: string
        }
        Returns: Json
      }
      confirm_pending_supplier: {
        Args: { p_request_id: string }
        Returns: Json
      }
      consume_spendable: {
        Args: {
          p_amount: number
          p_metadata?: Json
          p_reference?: string
          p_source: string
          p_user_id: string
        }
        Returns: Json
      }
      contact_chat_admin_name: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      contact_chat_close: {
        Args: { p_chat_id: string; p_reason: string }
        Returns: Json
      }
      contact_chat_join: { Args: { p_chat_id: string }; Returns: Json }
      create_lunch_allowance_batch: {
        Args: {
          p_amount: number
          p_date: string
          p_items: Json
          p_notes: string
        }
        Returns: Json
      }
      create_timothy_auth_account: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      create_withdrawal_verification_code: {
        Args: {
          p_approver_email: string
          p_approver_phone: string
          p_withdrawal_request_id: string
        }
        Returns: Json
      }
      credit_daily_loyalty: {
        Args: { p_date?: string }
        Returns: {
          items: number
          total: number
          user_id: string
        }[]
      }
      current_user_email: { Args: Record<PropertyKey, never>; Returns: string }
      daily_finance_snapshot: {
        Args: { p_end: string; p_start: string }
        Returns: Json
      }
      decide_admin_approval: {
        Args: {
          p_comments?: string
          p_decision: string
          p_expected_updated_at?: string
          p_reason?: string
          p_request_id: string
        }
        Returns: Json
      }
      decide_deletion_request: {
        Args: {
          p_comments?: string
          p_decision: string
          p_expected_updated_at?: string
          p_request_id: string
        }
        Returns: Json
      }
      decide_finance_approval: {
        Args: {
          p_comments?: string
          p_decision: string
          p_expected_updated_at?: string
          p_reason?: string
          p_request_id: string
        }
        Returns: Json
      }
      decide_loan_repayment_request: {
        Args: { p_approve: boolean; p_id: string; p_seen_amount: number }
        Returns: Json
      }
      decide_lunch_allowance_batch: {
        Args: { p_batch_id: string; p_decision: string; p_reason: string }
        Returns: Json
      }
      decline_loan_counter_offer: { Args: { p_loan_id: string }; Returns: Json }
      decline_my_admin_withdrawal: { Args: { _id: string }; Returns: Json }
      decline_pending_supplier: {
        Args: { p_real_supplier_id: string; p_request_id: string }
        Returns: Json
      }
      deduct_from_inventory_batches: {
        Args: {
          p_coffee_type: string
          p_customer?: string
          p_quantity_kg: number
          p_sale_id?: string
        }
        Returns: {
          batch_code: string
          batch_id: string
          deducted_kg: number
        }[]
      }
      delete_duplicate_coffee_record: {
        Args: { p_reason?: string; p_record_id: string }
        Returns: Json
      }
      delivery_lab_reports: {
        Args: { p_batch_number?: string; p_delivery_id?: string }
        Returns: Json
      }
      display_public_prices: { Args: Record<PropertyKey, never>; Returns: Json }
      display_public_staff: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          department: string
          id: string
          name: string
          position: string
        }[]
      }
      display_supplier_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      drain_meal_notice_retry: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ensure_inventory_batch_source_for_record: {
        Args: { p_coffee_record_id: string }
        Returns: Json
      }
      erp_department_action: {
        Args: {
          p_action: string
          p_expected_updated_at: string
          p_fields: Json
          p_id: string
          p_kind: string
        }
        Returns: Json
      }
      erp_employee_directory: { Args: { p_access?: boolean }; Returns: Json }
      erp_eudr_action: {
        Args: { p_action: string; p_data: Json }
        Returns: Json
      }
      erp_finance_action: {
        Args: {
          p_action: string
          p_fields: Json
          p_id: string
          p_version: string
        }
        Returns: Json
      }
      erp_procurement_tracking: { Args: { p_kind: string }; Returns: Json }
      erp_set_employee_enabled: {
        Args: {
          p_employee_id: string
          p_enabled: boolean
          p_expected_updated_at: string
          p_reason: string
        }
        Returns: Json
      }
      erp_update_employee_access: {
        Args: {
          p_employee_id: string
          p_expected_updated_at: string
          p_permissions: string[]
          p_role: string
        }
        Returns: Json
      }
      expire_old_bookings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finalize_bank_deposit_request: {
        Args: { p_payment_reference?: string; p_request_id: string }
        Returns: Json
      }
      finalize_treasury_momo_deposit: {
        Args: { p_error?: string; p_reference: string; p_status: string }
        Returns: Json
      }
      finance_decline_salary: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: Json
      }
      finance_release_salary: { Args: { p_payment_id: string }; Returns: Json }
      finance_switch_blocking: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          expires_at: string
          kind: string
          reason: string
          request_id: string
          since: string
          staff_name: string
        }[]
      }
      finance_switch_on: { Args: Record<PropertyKey, never>; Returns: boolean }
      finance_switch_status: { Args: Record<PropertyKey, never>; Returns: Json }
      finish_settings_alert: {
        Args: { p_error?: string; p_id: string; p_sent: boolean }
        Returns: undefined
      }
      fix_denis_auth_final: { Args: Record<PropertyKey, never>; Returns: Json }
      generate_support_ticket_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      generate_verification_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_active_scheduled_meeting_for_user: {
        Args: { _user_id: string }
        Returns: {
          attendance_status: string
          call_id: string
          department: string
          kind: string
          meeting_id: string
          scheduled_for: string
          started_at: string
          title: string
        }[]
      }
      get_all_active_codes: {
        Args: { _lookup: string }
        Returns: {
          category: string
          code: string
          created_at: string
          expires_at: string
          label: string
          recipient_email: string
        }[]
      }
      get_all_wallet_balances: {
        Args: Record<PropertyKey, never>
        Returns: {
          user_id: string
          wallet_balance: number
        }[]
      }
      get_auth_users_by_emails: {
        Args: { emails: string[] }
        Returns: {
          email: string
          id: string
        }[]
      }
      get_available_to_request: { Args: { user_uuid: string }; Returns: number }
      get_available_to_request_safe: {
        Args: { user_uuid: string }
        Returns: number
      }
      get_available_to_request_text: {
        Args: { user_uuid: string }
        Returns: number
      }
      get_budget_wallet_balance: {
        Args: { _employee_id: string }
        Returns: number
      }
      get_chat_participants_info: {
        Args: { _user_ids: string[] }
        Returns: {
          auth_user_id: string
          avatar_url: string
          email: string
          name: string
        }[]
      }
      get_chat_presence: {
        Args: { _user_ids: string[] }
        Returns: {
          last_seen: string
          status: string
          user_id: string
        }[]
      }
      get_current_employee: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_name: string | null
          account_number: string | null
          address: string | null
          alt_email: string | null
          alt_phone: string | null
          alternative_bank: string | null
          auth_user_id: string | null
          avatar_url: string | null
          bank_email: string | null
          bank_name: string | null
          bank_phone: string | null
          bypass_sms_verification: boolean | null
          created_at: string
          date_of_birth: string | null
          department: string
          disabled: boolean | null
          disabled_at: string | null
          disabled_reason: string | null
          district: string | null
          email: string
          emergency_contact: string | null
          employee_id: string | null
          exclude_from_salary_increment: boolean
          gender: string | null
          id: string
          is_training_account: boolean | null
          join_date: string
          last_notified_role: string | null
          marital_status: string | null
          name: string
          national_id_name: string | null
          national_id_number: string | null
          next_of_kin_name: string | null
          next_of_kin_phone: string | null
          next_of_kin_relationship: string | null
          nssf_number: string | null
          permissions: string[]
          phone: string | null
          position: string
          profile_completed: boolean | null
          role: string
          role_notification_shown_at: string | null
          salary: number
          salary_increment_excluded_at: string | null
          salary_increment_excluded_reason: string | null
          status: string
          tin_number: string | null
          training_progress: number | null
          tribe: string | null
          updated_at: string
          wallet_account_number: string
          wallet_frozen: boolean | null
          wallet_frozen_at: string | null
          wallet_frozen_by: string | null
          wallet_frozen_reason: string | null
          wallet_locked_amount: number
          wallet_locked_at: string | null
          wallet_locked_percentage: number | null
          wallet_locked_reason: string | null
        }
        SetofOptions: {
          from: "*"
          to: "employees"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      get_current_user_department: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_email: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_effective_wallet_balance: {
        Args: { p_user_id: string }
        Returns: number
      }
      get_employee_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          auth_user_id: string
          avatar_url: string
          department: string
          email: string
          id: string
          job_position: string
          name: string
        }[]
      }
      get_employee_directory_safe: {
        Args: Record<PropertyKey, never>
        Returns: {
          department: string
          email: string
          employee_id: string
          id: string
          name: string
          phone: string
          position: string
          role: string
          status: string
        }[]
      }
      get_employee_display_name: {
        Args: { _auth_user_id: string }
        Returns: string
      }
      get_finance_payment_assignees: {
        Args: Record<PropertyKey, never>
        Returns: {
          department: string
          email: string
          job_title: string
          name: string
        }[]
      }
      get_guarantor_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          id: string
          name: string
          phone: string
        }[]
      }
      get_instant_withdrawal_eligibility: {
        Args: { p_user_email: string }
        Returns: Json
      }
      get_latest_login_code: {
        Args: { _lookup: string }
        Returns: {
          code: string
          created_at: string
          expires_at: string
          recipient_email: string
          template_name: string
        }[]
      }
      get_loyalty_awards_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_maintenance_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          expected_back_online: string
          is_active: boolean
          reason: string
          scheduled_active: boolean
          scheduled_back_online: string
          scheduled_reason: string
          server_now: string
        }[]
      }
      get_my_fraud_lock: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          is_locked: boolean
          user_name: string
        }[]
      }
      get_my_pending_admin_withdrawal: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          created_at: string
          employee_email: string
          employee_id: string
          employee_name: string
          id: string
          initiated_by: string
          initiated_by_name: string
          pin_expires_at: string
          reason: string
          status: string
        }[]
      }
      get_my_unseen_birthday_wishes: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          sender_name: string
          wish_id: string
        }[]
      }
      get_or_create_grn_pay_code: {
        Args: { p_batch_number: string }
        Returns: string
      }
      get_or_create_inventory_batch_for_day: {
        Args: { p_batch_date: string; p_coffee_type: string }
        Returns: string
      }
      get_overdraft_account: {
        Args: { user_email: string }
        Returns: {
          approved_at: string
          approved_limit: number
          available_overdraft: number
          days_negative: number
          first_negative_at: string
          frozen: boolean
          id: string
          interest_rate_bps: number
          last_used_at: string
          outstanding_balance: number
          status: string
          total_interest: number
          user_id: string
        }[]
      }
      get_overdraft_spendable: { Args: { p_user_id: string }; Returns: Json }
      get_payment_summary_by_date: {
        Args: { end_date: string; start_date: string }
        Returns: {
          avg_payment_ugx: number
          bank_transfer_count: number
          cash_count: number
          cheque_count: number
          mobile_money_count: number
          payment_date: string
          total_amount_ugx: number
          total_payments: number
        }[]
      }
      get_pending_wallet_commitments: {
        Args: { p_user_email?: string; p_user_id: string }
        Returns: number
      }
      get_pending_withdrawals: { Args: { user_uuid: string }; Returns: number }
      get_pending_withdrawals_safe: {
        Args: { user_uuid: string }
        Returns: number
      }
      get_pending_withdrawals_text: {
        Args: { user_uuid: string }
        Returns: number
      }
      get_public_employee_profile: {
        Args: { _lookup: string }
        Returns: {
          emp_avatar_url: string
          emp_department: string
          emp_email: string
          emp_employee_id: string
          emp_join_date: string
          emp_name: string
          emp_phone: string
          emp_position: string
          emp_status: string
        }[]
      }
      get_public_supplier_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_spendable_wallet_balance: {
        Args: { p_user_id: string }
        Returns: number
      }
      get_sunday_withdrawals_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_system_maintenance_recovery: {
        Args: Record<PropertyKey, never>
        Returns: {
          recovery_key: string
          recovery_pin: string
        }[]
      }
      get_today_birthday_colleagues: {
        Args: Record<PropertyKey, never>
        Returns: {
          already_wished: boolean
          avatar_url: string
          department: string
          employee_id: string
          employee_position: string
          name: string
        }[]
      }
      get_treasury_accounts_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_unified_user_id: { Args: { input_email: string }; Returns: string }
      get_user_balance_data: {
        Args: { user_email: string }
        Returns: {
          auth_user_id: string
          available_balance: number
          email: string
          name: string
          pending_withdrawals: number
          wallet_balance: number
        }[]
      }
      get_user_balance_safe: {
        Args: { user_email: string }
        Returns: {
          auth_user_id: string
          available_balance: number
          email: string
          name: string
          pending_withdrawals: number
          wallet_balance: number
        }[]
      }
      get_user_role:
        | { Args: Record<PropertyKey, never>; Returns: string }
        | {
            Args: { _user_id: string }
            Returns: Database["public"]["Enums"]["app_role"]
          }
      get_wallet_account_identity: {
        Args: { p_email?: string }
        Returns: {
          name: string
          wallet_account_number: string
        }[]
      }
      get_wallet_balance: { Args: { user_uuid: string }; Returns: number }
      get_wallet_balance_before: {
        Args: { p_before: string; p_user_id: string }
        Returns: number
      }
      get_wallet_balance_safe: { Args: { user_uuid: string }; Returns: number }
      get_wallet_balance_text: { Args: { user_uuid: string }; Returns: number }
      get_wallet_ledger_balance: {
        Args: { p_user_id: string }
        Returns: number
      }
      get_wallet_transfer_recipients: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          id: string
          name: string
          phone: string
          wallet_account_number: string
        }[]
      }
      get_yo_payments_audit: {
        Args: {
          p_end_date?: string
          p_source?: string
          p_start_date?: string
          p_status?: string
        }
        Returns: {
          amount: number
          approved_by: string
          description: string
          id: string
          initiated_by: string
          metadata: Json
          occurred_at: string
          phone: string
          recipient_name: string
          source: string
          status: string
          yo_reference: string
        }[]
      }
      gosentepay_balance_adjust: {
        Args: {
          p_by?: string
          p_delta: number
          p_notes: string
          p_reference: string
          p_type: string
        }
        Returns: number
      }
      gosentepay_reverse_payout: {
        Args: { p_reason?: string; p_reference: string }
        Returns: number
      }
      "great pearl": { Args: { conversation_id: string }; Returns: boolean }
      has_active_loan_obligation: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      has_any_v3_role: {
        Args: {
          _roles: Database["public"]["Enums"]["v3_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_face_credential: { Args: { p_email: string }; Returns: boolean }
      has_overdraft_loan_backstop: {
        Args: { p_reserve?: number; p_user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_v3_role: {
        Args: {
          _role: Database["public"]["Enums"]["v3_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hash_vault_reset_code: { Args: { p_code: string }; Returns: string }
      identify_face_descriptor: {
        Args: { p_descriptor: Json }
        Returns: {
          distance: number
          matched_email: string
          matched_user_id: string
        }[]
      }
      insert_quality_assessment: {
        Args: { assessment_data: Json }
        Returns: Json
      }
      invalidate_other_sessions: {
        Args: { p_current_session_token: string; p_user_id: string }
        Returns: undefined
      }
      invalidate_request_tokens: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      is_active_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_hr_or_finance: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_admin_or_hr: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_batch_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_conversation_member: { Args: { conv_id: string }; Returns: boolean }
      is_current_user_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_current_user_admin_by_role: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_current_user_administrator: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_finance_or_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_group_call_participant: {
        Args: { _call_id: string }
        Returns: boolean
      }
      is_hr_or_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_ip_whitelisted: { Args: { check_ip: string }; Returns: boolean }
      is_loan_appeal_admin: { Args: { _uid: string }; Returns: boolean }
      is_manager_or_above: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_privileged_editor: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_privileged_realtime_subscriber: {
        Args: { _user_id: string }
        Returns: boolean
      }
      is_procurement_reviewer: { Args: { _user_id: string }; Returns: boolean }
      is_quality_or_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_quotation_approver: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_super_admin: { Args: { _uid: string }; Returns: boolean }
      is_supervisor_or_above: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_user_role: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_v3_admin: { Args: { _user_id: string }; Returns: boolean }
      is_valid_grn_pay_code: { Args: { p_code: string }; Returns: boolean }
      issue_agent_payment_slips: {
        Args: { p_count: number }
        Returns: string[]
      }
      issue_per_diem_form: {
        Args: { p_data: Json }
        Returns: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          award_id: string | null
          created_at: string
          created_by: string
          document_number: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id: string
          printed_at: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "per_diem_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      issue_quality_form_numbers: {
        Args: { p_count?: number; p_issued_by_name?: string }
        Returns: string[]
      }
      issue_store_report_form_numbers: {
        Args: { p_count?: number; p_issued_by_name?: string }
        Returns: string[]
      }
      issue_withdrawal_request_otp: {
        Args: {
          p_code: string
          p_employee_email: string
          p_phone: string
          p_user_id: string
        }
        Returns: Json
      }
      ledger_entry_counts_in_wallet: {
        Args: { p_entry_type: string; p_metadata: Json }
        Returns: boolean
      }
      link_quality_posting: {
        Args: { p_delivery_id?: string; p_id: string; p_order_id?: string }
        Returns: Json
      }
      list_overdraft_accounts_admin: {
        Args: { p_email: string }
        Returns: {
          activation_fee: number
          activation_fee_paid: boolean
          application_id: string | null
          approved_at: string | null
          approved_by: string | null
          approved_limit: number
          auto_managed: boolean
          charges_paused: boolean
          charges_paused_at: string | null
          charges_paused_by: string | null
          charges_paused_reason: string | null
          closed_at: string | null
          created_at: string
          employee_email: string
          employee_name: string | null
          first_negative_at: string | null
          frozen: boolean
          id: string
          interest_rate_bps: number
          last_interest_at: string | null
          last_used_at: string | null
          outstanding_balance: number
          status: string
          total_drawn: number
          total_interest: number
          total_recovered: number
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "overdraft_accounts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_overdraft_applications_admin: {
        Args: { p_email: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          approved_limit: number | null
          calculated_limit: number
          created_at: string
          employee_email: string
          employee_name: string | null
          factors: Json | null
          id: string
          reason: string | null
          rejection_reason: string | null
          requested_amount: number
          status: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "overdraft_applications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      loan_early_payoff: {
        Args: {
          p_loan: Omit<
            Database["public"]["Tables"]["loans"]["Row"],
            Database["public"]["Tables"]["loans"]["ComputedFields"]
          >
          p_today?: string
        }
        Returns: number
      }
      loan_early_payoff_by_id: { Args: { p_loan_id: string }; Returns: number }
      loan_repay_wallet_available: {
        Args: { p_email: string }
        Returns: number
      }
      loan_wallet_repayment_quote: {
        Args: { p_loan_id: string }
        Returns: Json
      }
      log_audit_action: {
        Args: {
          p_action: string
          p_reason?: string
          p_record_data?: Json
          p_record_id: string
          p_table_name: string
        }
        Returns: string
      }
      lookup_issued_meal_form: {
        Args: { p_number: string }
        Returns: {
          created_at: string
          document_number: string
          printed_at: string
        }[]
      }
      loyalty_award_mode: { Args: Record<PropertyKey, never>; Returns: string }
      loyalty_awards_suspended: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mark_gosentepay_payout_outcome: {
        Args: { p_accepted: boolean; p_reference: string }
        Returns: boolean
      }
      mark_maintenance_recovery_sms: {
        Args: { p_id: string; p_phone: string }
        Returns: Json
      }
      mark_meal_forms_printed: {
        Args: { p_numbers: string[] }
        Returns: number
      }
      mark_meeting_no_shows: { Args: { _meeting_id: string }; Returns: number }
      mark_messages_delivered: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_messages_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      mark_my_birthday_wishes_seen: {
        Args: { p_wish_ids: string[] }
        Returns: number
      }
      mark_per_diem_form_printed: { Args: { p_id: string }; Returns: undefined }
      migrate_approved_assessments_to_finance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      migrate_batch_numbers_to_new_format: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      milling_unremitted_total: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      my_overdraft_used_against_lock: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      my_unclaimed_sunday_days: {
        Args: { p_from: string; p_to: string }
        Returns: string[]
      }
      next_batch_number: { Args: { p_date?: string }; Returns: string }
      next_dispatch_monitoring_form_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      next_fuel_voucher_number: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      normalize_grn_pay_code: { Args: { p_code: string }; Returns: string }
      notify_quality_staff: {
        Args: {
          _heads_only: boolean
          _message: string
          _priority?: string
          _title: string
        }
        Returns: undefined
      }
      overdraft_activate: { Args: { p_email: string }; Returns: Json }
      overdraft_charge_withdrawal_access_fees: {
        Args: { p_since?: string }
        Returns: Json
      }
      overdraft_daily_maintenance: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      overdraft_deactivate: { Args: { p_email: string }; Returns: Json }
      overdraft_post_repayment_fee: {
        Args: {
          p_context?: Json
          p_parent_reference: string
          p_portion: number
          p_user_id: string
        }
        Returns: Json
      }
      overdraft_repayment_position: {
        Args: { p_amount: number; p_user_id: string }
        Returns: Json
      }
      overdraft_sync_active_limits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      overdraft_used_against_lock: {
        Args: { p_user_id: string }
        Returns: number
      }
      patricia_cooking_requests: { Args: { p_month: string }; Returns: Json }
      post_grn_cash_settlement: {
        Args: {
          p_expected_amount: number
          p_idempotency_key: string
          p_lot_id: string
          p_method: string
          p_notes?: string
          p_settlement_date: string
          p_voucher_ref: string
        }
        Returns: Json
      }
      post_treasury_profit: {
        Args: {
          p_amount: number
          p_description: string
          p_metadata?: Json
          p_reference: string
          p_user_email?: string
          p_user_name?: string
        }
        Returns: string
      }
      prepare_approval_withdrawal: {
        Args: {
          p_actor_email: string
          p_phone: string
          p_provider: string
          p_provider_reference: string
          p_request_id: string
        }
        Returns: Json
      }
      prepare_gosentepay_payout: {
        Args: { p_amount: number; p_reference: string }
        Returns: boolean
      }
      process_daily_salary_credits: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      process_monthly_payroll: { Args: { p_month?: string }; Returns: Json }
      process_salary_credits_for_date: {
        Args: { target_date: string }
        Returns: Json
      }
      promote_assessed_to_inventory: {
        Args: Record<PropertyKey, never>
        Returns: {
          batches_created: number
          records_linked: number
          records_updated: number
          total_kg: number
        }[]
      }
      qr_access_enroll_device: {
        Args: {
          _device_label?: string
          _lookup: string
          _otp: string
          _pin: string
        }
        Returns: Json
      }
      qr_access_get_codes: {
        Args: { _device_token: string; _lookup: string; _pin: string }
        Returns: Json
      }
      qr_access_request_otp: {
        Args: { _lookup: string; _purpose: string }
        Returns: Json
      }
      qr_access_set_pin: {
        Args: { _lookup: string; _new_pin: string; _otp: string }
        Returns: Json
      }
      qr_access_status: {
        Args: { _device_token?: string; _lookup: string }
        Returns: Json
      }
      qr_access_verify_pin: {
        Args: { _device_token: string; _lookup: string; _pin: string }
        Returns: Json
      }
      quality_outlook_status: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      quality_posting_candidates: { Args: { p_id: string }; Returns: Json }
      rebuild_inventory_batches: {
        Args: Record<PropertyKey, never>
        Returns: {
          batches_created: number
          records_linked: number
          total_kg: number
        }[]
      }
      recompute_loan_paid_from_ledger: {
        Args: { p_loan_id: string }
        Returns: {
          new_paid: number
          new_remaining: number
          old_paid: number
          out_loan_id: string
        }[]
      }
      reconcile_gosente_withdrawal: {
        Args: {
          p_evidence: Json
          p_outcome: string
          p_reference: string
          p_request_id: string
        }
        Returns: Json
      }
      reconcile_instant_withdrawal: {
        Args: {
          p_evidence: Json
          p_instant_id: string
          p_outcome: string
          p_reference: string
        }
        Returns: Json
      }
      record_meeting_attendance: {
        Args: { _meeting_id: string; _status: string }
        Returns: Json
      }
      record_patricia_salary_instalment: {
        Args: {
          p_notes: string
          p_paid_on: string
          p_reference: string
          p_submission_id: string
        }
        Returns: Json
      }
      record_treasury_entry: {
        Args: {
          p_amount: number
          p_category: Database["public"]["Enums"]["treasury_category"]
          p_channel: Database["public"]["Enums"]["treasury_channel"]
          p_description: string
          p_direction: Database["public"]["Enums"]["treasury_direction"]
          p_metadata: Json
          p_performed_by: string
          p_reference: string
          p_related_user_email: string
          p_related_user_name: string
        }
        Returns: string
      }
      recover_gosentepay_payout_accounting: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      red_flag_form_key: { Args: { value: string }; Returns: string }
      red_flag_missing_analysis: {
        Args: { has_file: boolean; has_sampling: boolean }
        Returns: boolean
      }
      refresh_current_week_allowances: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      refresh_monthly_payment_summary: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reject_budget_withdrawal: {
        Args: { _reason: string; _request_id: string }
        Returns: Json
      }
      reject_device_token: { Args: { p_token: string }; Returns: Json }
      reject_transfer_reversal: {
        Args: { p_notes?: string; p_request_id: string }
        Returns: Json
      }
      release_secured_wallet_withdrawal: {
        Args: { p_ledger_reference: string; p_reason: string }
        Returns: Json
      }
      remote_work_daily_summary: { Args: { p_date: string }; Returns: Json }
      remote_work_daily_timeline: { Args: { p_date: string }; Returns: Json }
      repay_loan_from_wallet: {
        Args: {
          p_amount: number
          p_loan_id: string
          p_reference: string
          p_seen_payoff: number
        }
        Returns: Json
      }
      repay_salary_advance_from_wallet: {
        Args: {
          p_advance_id: string
          p_amount: number
          p_use_overdraft?: boolean
        }
        Returns: Json
      }
      request_loan_wallet_repayment: {
        Args: { p_amount: number; p_loan_id: string }
        Returns: Json
      }
      request_transfer_reversal: {
        Args: { p_ledger_entry_id: string; p_reason: string }
        Returns: Json
      }
      reset_money_requests_to_pending_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          id: string
          new_stage: string
          old_stage: string
          request_type: string
        }[]
      }
      resolve_coffee_flag: {
        Args: {
          p_action: string
          p_keep?: string
          p_note?: string
          p_target: string
          p_value?: number
        }
        Returns: Json
      }
      resolve_grn_reference: { Args: { p_code: string }; Returns: string }
      resolve_guarantor_recovery_appeal: {
        Args: {
          p_appeal_id: string
          p_notes?: string
          p_penalty_rate?: number
          p_uphold: boolean
        }
        Returns: Json
      }
      resolve_login_email: { Args: { p_email: string }; Returns: string }
      restore_sale_inventory: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      return_meal_for_correction: {
        Args: { p_id: string; p_reason: string; p_revision: number }
        Returns: Json
      }
      reverse_treasury_profit: {
        Args: {
          p_amount: number
          p_description: string
          p_metadata?: Json
          p_reference: string
          p_user_email?: string
          p_user_name?: string
        }
        Returns: string
      }
      reverse_wallet_transfer: {
        Args: { p_admin_reason: string; p_ledger_entry_id: string }
        Returns: Json
      }
      review_per_diem_request: {
        Args: { p_approve: boolean; p_id: string; p_reason?: string }
        Returns: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          award_id: string | null
          created_at: string
          created_by: string
          document_number: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id: string
          printed_at: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "per_diem_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_quality_posting: {
        Args: { p_id: string; p_notes: string; p_status: string }
        Returns: Json
      }
      review_system_red_flag: {
        Args: { p_claim?: boolean; p_id: string; p_notes: string }
        Returns: Json
      }
      revoke_grn_prints: {
        Args: { p_lot_ids: string[]; p_reason: string }
        Returns: number
      }
      ring_doorbell: {
        Args: { _event: string; _users: string[] }
        Returns: undefined
      }
      scan_system_red_flags: { Args: Record<PropertyKey, never>; Returns: Json }
      seasonal_greeting: { Args: Record<PropertyKey, never>; Returns: Json }
      secure_wallet_withdrawal: {
        Args: {
          p_actor: string
          p_amount: number
          p_description: string
          p_ledger_reference: string
          p_metadata?: Json
          p_provider: string
          p_provider_reference: string
          p_user_id: string
        }
        Returns: Json
      }
      selected_qr_enroll_impl: {
        Args: {
          _device_label?: string
          _lookup: string
          _otp: string
          _pin: string
        }
        Returns: Json
      }
      selected_qr_set_pin_impl: {
        Args: { _lookup: string; _new_pin: string; _otp: string }
        Returns: Json
      }
      selected_security_is_self: { Args: { doc: Json }; Returns: boolean }
      selected_staff_module_access: {
        Args: { p_modules: string[] }
        Returns: boolean
      }
      send_birthday_wish: {
        Args: { p_recipient_employee_id: string }
        Returns: Json
      }
      send_print_jobs_to_user: {
        Args: { p_job_ids: string[]; p_recipient_user_id: string }
        Returns: number
      }
      server_edge_headers: { Args: Record<PropertyKey, never>; Returns: Json }
      set_loyalty_awards_enabled: {
        Args: { p_enabled: boolean }
        Returns: Json
      }
      set_maintenance_mode: {
        Args: {
          p_activate: boolean
          p_activated_by?: string
          p_expected_back_online?: string
          p_reason?: string
          p_recovery_key?: string
          p_recovery_pin?: string
        }
        Returns: Json
      }
      set_withdrawal_approved_amount: {
        Args: {
          p_amount: number
          p_expected_updated_at?: string
          p_request_id: string
        }
        Returns: Json
      }
      settings_alert_auth: { Args: { p_token: string }; Returns: boolean }
      settle_gosentepay_payout: {
        Args: { p_reference: string }
        Returns: boolean
      }
      sg_is_automation: { Args: Record<PropertyKey, never>; Returns: boolean }
      sign_loan_revision: {
        Args: {
          p_accepted_at: string
          p_loan_id: string
          p_signature: string
          p_terms_version: string
        }
        Returns: Json
      }
      staff_call_reach: { Args: { _user_id: string }; Returns: string }
      submit_legacy_store_clearance: {
        Args: { p: Json }
        Returns: {
          approved_by: string | null
          attachments: NonNullable<Json>
          clearance_date: string
          coffee_type: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          delivery_note_number: string | null
          destination_buyer: string | null
          dispatch_report_id: string | null
          driver_name: string | null
          driver_phone: string | null
          form_number: string | null
          id: string
          items: NonNullable<Json>
          procurement_confirmed_at: string | null
          procurement_confirmed_by: string | null
          procurement_status: string
          received_by_driver: string | null
          released_by: string | null
          remarks: string | null
          sale_attached_at: string | null
          sale_attached_by: string | null
          sale_basis: string | null
          sale_id: string | null
          total_bags: number
          total_weight_kg: number
          updated_at: string
          vehicle_registration: string | null
          warehouse: string | null
        }
        SetofOptions: {
          from: "*"
          to: "store_clearance_forms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_meal_correction: {
        Args: {
          p_amount: number
          p_description: string
          p_id: string
          p_notes?: string
          p_revision: number
        }
        Returns: Json
      }
      submit_per_diem_form: {
        Args: { p_number: string }
        Returns: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          award_id: string | null
          created_at: string
          created_by: string
          document_number: string
          employee_email: string
          employee_id: string
          employee_name: string
          form_data: NonNullable<Json>
          id: string
          printed_at: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "per_diem_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_procurement_review: {
        Args: {
          _amount?: number
          _decision: string
          _edited_amount?: number
          _edited_description?: string
          _notes?: string
          _recommended_admin_email?: string
          _recommended_admin_name?: string
          _record_id: string
          _request_title?: string
          _requested_by?: string
          _source_table: string
        }
        Returns: Json
      }
      sync_overdraft_outstanding_from_wallet: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      sync_overdraft_recovery_from_wallet:
        | {
            Args: { p_source_ledger_id?: string; p_user_id: string }
            Returns: Json
          }
        | {
            Args: {
              p_credit_amount?: number
              p_source_ledger_id?: string
              p_user_id: string
            }
            Returns: Json
          }
      sync_unlinked_coffee_to_batches: {
        Args: { p_coffee_type?: string }
        Returns: {
          batches_created: number
          records_linked: number
          total_kg: number
        }[]
      }
      test_rls_auth_context: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_uid: string
          employee_email: string
          employee_found: boolean
          employee_role: string
          employee_status: string
          has_qc_create: boolean
          has_qc_general: boolean
        }[]
      }
      trade_allocate: {
        Args: {
          p_contract_id: string
          p_item_id: string
          p_kg: number
          p_kind: string
          p_request_key: string
          p_spot_reason?: string
        }
        Returns: Json
      }
      trade_allocation_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          allocated_kg: number
          bucket: string
          business_date: string
          buyer: string
          item_id: string
          item_kind: string
          kg: number
          quality: string
          ref: string
          remaining_kg: number
        }[]
      }
      trade_contract_limits: {
        Args: { p_contract: string }
        Returns: Record<string, unknown>
      }
      trade_decide_extension: {
        Args: { p_approve: boolean; p_id: string }
        Returns: Json
      }
      trade_raise_exception: {
        Args: {
          p_clearance: string
          p_contract: string
          p_details: string
          p_due: string
          p_kind: string
          p_owner: string
          p_sale: string
        }
        Returns: Json
      }
      trade_request_extension: {
        Args: {
          p_contract: string
          p_doc: string
          p_extra_kg: number
          p_new_end: string
          p_reason: string
        }
        Returns: Json
      }
      trade_resolve_exception: {
        Args: { p_id: string; p_resolution: string }
        Returns: Json
      }
      trade_reverse_allocation: {
        Args: { p_id: string; p_reason: string }
        Returns: Json
      }
      transfer_wallet_funds: {
        Args: {
          p_amount: number
          p_receiver_email: string
          p_receiver_name: string
          p_receiver_user_id: string
          p_reference: string
          p_sender_email: string
          p_sender_name: string
          p_sender_user_id: string
        }
        Returns: Json
      }
      transfer_wallet_funds_secure: {
        Args: {
          p_amount: number
          p_receiver_email: string
          p_reference: string
          p_use_overdraft?: boolean
        }
        Returns: Json
      }
      treasury_account_post: {
        Args: {
          p_account: string
          p_amount: number
          p_counter?: string
          p_description?: string
          p_direction: string
          p_email?: string
          p_ledger_id?: string
          p_metadata?: Json
          p_name?: string
          p_performed_by?: string
          p_reference?: string
        }
        Returns: number
      }
      treasury_apply_cash_payout_source: {
        Args: { p_by: string; p_entry_id: string; p_source: string }
        Returns: Json
      }
      treasury_bank_movement: {
        Args: {
          p_amount: number
          p_description?: string
          p_direction: string
          p_fee?: number
        }
        Returns: Json
      }
      treasury_cash_source_at_payout: {
        Args: { p_by: string; p_reference: string; p_source: string }
        Returns: Json
      }
      treasury_difference_breakdown: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      treasury_external_payout: {
        Args: {
          p_account: string
          p_amount: number
          p_description?: string
          p_email?: string
          p_metadata?: Json
          p_name?: string
          p_performed_by?: string
          p_reference: string
        }
        Returns: Json
      }
      treasury_external_reverse: {
        Args: {
          p_account: string
          p_amount: number
          p_description?: string
          p_performed_by?: string
          p_reference: string
        }
        Returns: Json
      }
      treasury_fund_account: {
        Args: {
          p_account: string
          p_amount: number
          p_channel?: string
          p_description?: string
        }
        Returns: Json
      }
      treasury_is_super_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      treasury_log_insufficient: {
        Args: {
          p_account: string
          p_amount: number
          p_context?: string
          p_reference?: string
        }
        Returns: string
      }
      treasury_move_funds: {
        Args: {
          p_amount: number
          p_description?: string
          p_from: string
          p_to: string
        }
        Returns: Json
      }
      treasury_overdraft_portion: {
        Args: { p_amount: number; p_exclude_self?: boolean; p_user_id: string }
        Returns: number
      }
      treasury_raise_alert: {
        Args: {
          p_account: string
          p_amount: number
          p_message: string
          p_metadata?: Json
          p_reference: string
        }
        Returns: undefined
      }
      treasury_reconciliation_snapshot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      treasury_resolve_account: {
        Args: {
          p_amount: number
          p_entry_type: string
          p_meta_type: string
          p_source: string
        }
        Returns: string
      }
      treasury_set_cash_payout_source: {
        Args: { p_entry_id: string; p_source: string }
        Returns: Json
      }
      treasury_set_threshold: {
        Args: { p_account: string; p_threshold: number }
        Returns: Json
      }
      treasury_undo_funding: { Args: { p_reference: string }; Returns: Json }
      trigger_daily_salary_processing: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      update_inventory_batch_source_for_record: {
        Args: { p_coffee_record_id: string }
        Returns: Json
      }
      update_my_remote_task: {
        Args: { p_note: string; p_status: string; p_task_id: string }
        Returns: Json
      }
      update_own_bank_details: {
        Args: {
          _account_name: string
          _account_number: string
          _bank_name: string
        }
        Returns: Json
      }
      update_own_employee_profile: {
        Args: {
          _account_name?: string
          _account_number?: string
          _address?: string
          _avatar_url?: string
          _bank_email?: string
          _bank_name?: string
          _bank_phone?: string
          _date_of_birth?: string
          _district?: string
          _emergency_contact?: string
          _gender?: string
          _marital_status?: string
          _national_id_name?: string
          _national_id_number?: string
          _next_of_kin_name?: string
          _next_of_kin_phone?: string
          _next_of_kin_relationship?: string
          _phone?: string
          _profile_completed?: boolean
          _tribe?: string
        }
        Returns: Json
      }
      user_can: {
        Args: { action_name: string; module_name: string }
        Returns: boolean
      }
      user_has_milling_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      user_has_module: { Args: { module_name: string }; Returns: boolean }
      user_has_permission: {
        Args: { permission_name: string }
        Returns: boolean
      }
      user_is_conversation_participant: {
        Args: { conversation_uuid: string }
        Returns: boolean
      }
      v3_allocate_to_contract: {
        Args: { p_batch_id: string; p_contract_id: string; p_kilograms: number }
        Returns: Json
      }
      v3_approve_payment: { Args: { p_payment_id: string }; Returns: Json }
      v3_complete_production_run: {
        Args: {
          p_black?: number
          p_dust?: number
          p_exportable: number
          p_grade?: string
          p_husks?: number
          p_moisture_loss?: number
          p_pods?: number
          p_run_id: string
          p_triage?: number
        }
        Returns: Json
      }
      v3_dispatch_transfer: {
        Args: {
          p_bags: number
          p_batch_id: string
          p_driver?: string
          p_kg: number
          p_seal?: string
          p_to_branch_id: string
          p_vehicle?: string
        }
        Returns: Json
      }
      v3_execute_payment: {
        Args: { p_method?: string; p_payment_id: string; p_reference?: string }
        Returns: Json
      }
      v3_issue_grn: {
        Args: { p_receiving_id: string; p_unit_price?: number }
        Returns: Json
      }
      v3_load_shipment: {
        Args: {
          p_bags?: number
          p_container?: string
          p_loaded_kg: number
          p_seal?: string
          p_shipment_id: string
          p_tare_kg?: number
        }
        Returns: Json
      }
      v3_log: {
        Args: {
          p_action: string
          p_after?: Json
          p_entity: string
          p_id: string
          p_reason?: string
        }
        Returns: undefined
      }
      v3_next_number: {
        Args: { p_column: string; p_prefix: string; p_table: string }
        Returns: string
      }
      v3_receive_transfer: {
        Args: {
          p_arrival_weight: number
          p_notes?: string
          p_seal_intact?: boolean
          p_transfer_id: string
        }
        Returns: Json
      }
      v3_release_allocation: {
        Args: { p_allocation_id: string; p_reason?: string }
        Returns: Json
      }
      v3_review_quality_analysis: {
        Args: {
          p_action: string
          p_analysis_id: string
          p_notes?: string
          p_price_adjustment?: number
        }
        Returns: Json
      }
      v3_start_production_run: {
        Args: {
          p_batch_id: string
          p_input_kg: number
          p_machine?: string
          p_method?: string
        }
        Returns: Json
      }
      v3_submit_quality_analysis: {
        Args: { p_analysis_id: string }
        Returns: Json
      }
      v3_topup_branch_float: {
        Args: {
          p_amount: number
          p_branch_id: string
          p_note?: string
          p_reference?: string
        }
        Returns: Json
      }
      validate_withdrawal_balance: {
        Args: { p_amount: number; p_user_id: string }
        Returns: boolean
      }
      vault_paid_pin_recovery: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      vault_pin_status: { Args: Record<PropertyKey, never>; Returns: Json }
      vault_set_pin: {
        Args: { p_current_pin?: string; p_pin: string; p_reset_code?: string }
        Returns: Json
      }
      vault_verify_pin: { Args: { p_pin: string }; Returns: Json }
      vendor_account_action: {
        Args: {
          p_action: string
          p_details?: Json
          p_offset?: number
          p_request?: string
          p_vendor?: string
        }
        Returns: Json
      }
      vendor_account_payments: {
        Args: { p_offset?: number; p_vendor: string }
        Returns: Json
      }
      verify_2fa_code: {
        Args: { _code: string; _email: string; _phone: string }
        Returns: Json
      }
      verify_admin_withdrawal_pin: {
        Args: { _id: string; _pin: string }
        Returns: Json
      }
      verify_and_deactivate_maintenance: {
        Args: { _code: string; _pin: string }
        Returns: boolean
      }
      verify_by_code: {
        Args: { _code: string }
        Returns: {
          code: string
          department: string
          employee_no: string
          id: string
          issued_at: string
          issued_to_name: string
          meta: Json
          position: string
          reference_no: string
          status: string
          subtype: string
          type: string
          valid_until: string
          workstation: string
        }[]
      }
      verify_device_token: { Args: { p_token: string }; Returns: Json }
      verify_email_otp: {
        Args: { _code: string; _email: string }
        Returns: Json
      }
      verify_face_descriptor: {
        Args: { p_descriptor: Json; p_email: string }
        Returns: string
      }
      verify_fraud_unlock_code: {
        Args: { _code: string; _lock_id: string }
        Returns: boolean
      }
      verify_internal_edge_secret: {
        Args: { p_secret: string }
        Returns: boolean
      }
      verify_login_otp: {
        Args: { _code: string; _user_id: string }
        Returns: Json
      }
      verify_maintenance_recovery_key: {
        Args: { _key: string }
        Returns: boolean
      }
      verify_maintenance_recovery_pin: {
        Args: { _pin: string }
        Returns: boolean
      }
      verify_store_delivery: {
        Args: {
          p_coffee_record_id: string
          p_notes?: string
          p_verified_bags: number
          p_verified_kg: number
        }
        Returns: Json
      }
      verify_withdrawal_code: {
        Args: { _code_id: string; _plaintext: string }
        Returns: boolean
      }
      verify_withdrawal_otp: {
        Args: { _code: string; _id: string }
        Returns: Json
      }
      verify_withdrawal_request_otp: {
        Args: { p_code: string; p_user_id: string }
        Returns: Json
      }
      waive_loan_penalty: {
        Args: { p_amount: number; p_loan_id: string; p_reason: string }
        Returns: Json
      }
      wake_loyalty_arrears_notices: {
        Args: { p_run_id: string }
        Returns: number
      }
      wallet_effective_balance_before: {
        Args: { p_before: string; p_user_id: string }
        Returns: number
      }
      weekly_performance_source: {
        Args: { p_week_start: string }
        Returns: Json
      }
      withdrawal_service_charge: { Args: { p_amount: number }; Returns: number }
    }
    Enums: {
      app_role:
        | "Super Admin"
        | "Administrator"
        | "Manager"
        | "User"
        | "Supervisor"
        | "finance_assistant"
        | "finance_manager"
        | "accountant"
        | "viewer"
      expense_status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "POSTED"
      lot_finance_status:
        | "READY_FOR_FINANCE"
        | "APPROVED_FOR_PAYMENT"
        | "PAID"
        | "ON_HOLD"
      payment_method: "CASH" | "CHEQUE" | "BANK_TRANSFER"
      payment_status: "PENDING_ADMIN_APPROVAL" | "POSTED" | "VOID"
      treasury_category:
        | "withdrawal"
        | "deposit"
        | "transfer"
        | "provider_payout"
        | "meal_plan"
        | "topup"
        | "reconciliation"
        | "adjustment"
        | "refund"
        | "fee"
      treasury_channel: "yo_payments" | "cash" | "bank" | "internal" | "other"
      treasury_direction: "credit" | "debit"
      v3_payment_status:
        | "draft"
        | "pending_approval"
        | "approved"
        | "paid"
        | "failed"
        | "cancelled"
      v3_receiving_status:
        | "draft"
        | "awaiting_quality"
        | "quality_submitted"
        | "awaiting_approval"
        | "approved"
        | "weighed"
        | "grn_issued"
        | "paid"
        | "rejected"
        | "cancelled"
      v3_role:
        | "managing_director"
        | "operations_manager"
        | "branch_manager"
        | "quality_manager"
        | "quality_officer"
        | "store_manager"
        | "storekeeper"
        | "production_manager"
        | "production_operator"
        | "trade_manager"
        | "logistics_manager"
        | "driver"
        | "export_manager"
        | "export_officer"
        | "compliance_officer"
        | "finance_manager"
        | "finance_officer"
        | "procurement_it"
        | "hr_admin"
        | "v3_admin"
      v3_shipment_status:
        | "planned"
        | "allocated"
        | "processing"
        | "documents_pending"
        | "ready_to_load"
        | "loaded"
        | "customs"
        | "shipped"
        | "delivered"
        | "closed"
        | "cancelled"
      v3_stock_state:
        | "awaiting_quality"
        | "awaiting_purchase"
        | "branch_stock"
        | "in_transit"
        | "main_store_received"
        | "production"
        | "processed_stock"
        | "allocated"
        | "export_ready"
        | "loaded"
        | "shipped"
        | "rejected"
        | "quarantined"
      v3_transfer_status:
        | "awaiting_approval"
        | "loading"
        | "dispatched"
        | "in_transit"
        | "arrived"
        | "under_verification"
        | "received"
        | "received_with_variance"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "Super Admin",
        "Administrator",
        "Manager",
        "User",
        "Supervisor",
        "finance_assistant",
        "finance_manager",
        "accountant",
        "viewer",
      ],
      expense_status: ["PENDING_APPROVAL", "APPROVED", "REJECTED", "POSTED"],
      lot_finance_status: [
        "READY_FOR_FINANCE",
        "APPROVED_FOR_PAYMENT",
        "PAID",
        "ON_HOLD",
      ],
      payment_method: ["CASH", "CHEQUE", "BANK_TRANSFER"],
      payment_status: ["PENDING_ADMIN_APPROVAL", "POSTED", "VOID"],
      treasury_category: [
        "withdrawal",
        "deposit",
        "transfer",
        "provider_payout",
        "meal_plan",
        "topup",
        "reconciliation",
        "adjustment",
        "refund",
        "fee",
      ],
      treasury_channel: ["yo_payments", "cash", "bank", "internal", "other"],
      treasury_direction: ["credit", "debit"],
      v3_payment_status: [
        "draft",
        "pending_approval",
        "approved",
        "paid",
        "failed",
        "cancelled",
      ],
      v3_receiving_status: [
        "draft",
        "awaiting_quality",
        "quality_submitted",
        "awaiting_approval",
        "approved",
        "weighed",
        "grn_issued",
        "paid",
        "rejected",
        "cancelled",
      ],
      v3_role: [
        "managing_director",
        "operations_manager",
        "branch_manager",
        "quality_manager",
        "quality_officer",
        "store_manager",
        "storekeeper",
        "production_manager",
        "production_operator",
        "trade_manager",
        "logistics_manager",
        "driver",
        "export_manager",
        "export_officer",
        "compliance_officer",
        "finance_manager",
        "finance_officer",
        "procurement_it",
        "hr_admin",
        "v3_admin",
      ],
      v3_shipment_status: [
        "planned",
        "allocated",
        "processing",
        "documents_pending",
        "ready_to_load",
        "loaded",
        "customs",
        "shipped",
        "delivered",
        "closed",
        "cancelled",
      ],
      v3_stock_state: [
        "awaiting_quality",
        "awaiting_purchase",
        "branch_stock",
        "in_transit",
        "main_store_received",
        "production",
        "processed_stock",
        "allocated",
        "export_ready",
        "loaded",
        "shipped",
        "rejected",
        "quarantined",
      ],
      v3_transfer_status: [
        "awaiting_approval",
        "loading",
        "dispatched",
        "in_transit",
        "arrived",
        "under_verification",
        "received",
        "received_with_variance",
        "cancelled",
      ],
    },
  },
} as const
