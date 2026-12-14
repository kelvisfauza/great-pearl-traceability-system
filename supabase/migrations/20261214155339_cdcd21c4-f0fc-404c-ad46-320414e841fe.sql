DROP TRIGGER IF EXISTS treasury_alert_on_withdrawal_failure ON public.approval_requests;
CREATE TRIGGER treasury_alert_on_withdrawal_failure
AFTER UPDATE OF payout_status ON public.approval_requests
FOR EACH ROW
WHEN (NEW.type = 'Withdrawal Request' OR NEW.details->>'request_type' = 'withdrawal')
EXECUTE FUNCTION public.record_withdrawal_failure_treasury_alert();

DROP TRIGGER IF EXISTS treasury_alert_on_withdrawal_failure ON archive.money_requests;
CREATE TRIGGER treasury_alert_on_withdrawal_failure
AFTER UPDATE OF payout_status ON archive.money_requests
FOR EACH ROW
WHEN (NEW.request_type = 'withdrawal')
EXECUTE FUNCTION public.record_withdrawal_failure_treasury_alert();