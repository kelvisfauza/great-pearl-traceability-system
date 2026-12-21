import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { SignedAvatarImage } from '@/components/ui/signed-avatar-image';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Shield,
  Building,
  Briefcase,
  Edit,
  Save,
  X,
  Camera,
  Lock,
  Key
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import LeaveApplication from './LeaveApplication';
import ContractTenureCard from './ContractTenureCard';

interface UserProfileProps {
  employee: any;
}

const UserProfile = ({ employee }: UserProfileProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const { fetchEmployeeData } = useAuth();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    emergency_contact: '',
    avatar_url: ''
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const handleSaveProfile = async () => {
    if (!employee) return;
    
    setIsSaving(true);
    try {
      // For main admin or users without proper employee records, skip database update
      if (employee.id === 'main-admin' || !employee.authUserId) {
        toast({ 
          title: "Info", 
          description: "Profile updates are not available for this account type.",
          variant: "default"
        });
        setIsSaving(false);
        setIsEditing(false);
        return;
      }

      // Contact details go through the own-profile routine, which every staff member may use; the direct
      // update below is refused for ordinary staff and used to report success without saving anything.
      const { data: saved, error } = await (supabase as any).rpc('update_own_employee_profile', {
        _phone: formData.phone?.trim() || null,
        _address: formData.address?.trim() || null,
        _emergency_contact: formData.emergency_contact?.trim() || null,
      });

      if (error || saved?.success !== true) {
        throw error || new Error('Profile was not saved');
      }

      if (formData.name.trim() && formData.name.trim() !== employee.name) {
        const { data: renamed, error: nameError } = await supabase
          .from('employees')
          .update({ name: formData.name.trim(), updated_at: new Date().toISOString() })
          .eq('auth_user_id', employee.authUserId)
          .select('id');
        if (nameError || !renamed?.length) {
          setIsEditing(false);
          toast({ title: "Contact details saved", description: "Your name was not changed. Ask Human Resources to correct it.", variant: "destructive" });
          if (fetchEmployeeData) await fetchEmployeeData();
          return;
        }
      }

      setIsEditing(false);
      toast({ title: "Success", description: "Profile updated successfully!" });
      if (fetchEmployeeData) await fetchEmployeeData();
    } catch (error) {
      console.error('Profile update error:', error);
      toast({
        title: "Error",
        description: "Failed to update profile",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    
    if (!file || !employee) {
      return;
    }

    setIsUploadingPhoto(true);
    try {
      if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
        toast({
          title: "Invalid file",
          description: "Please select an image under 5MB",
          variant: "destructive"
        });
        setIsUploadingPhoto(false);
        return;
      }

      // Upload to Supabase storage.
      // Path MUST start with the auth.uid() folder — storage RLS enforces
      // (storage.foldername(name))[1] = auth.uid()::text
      const fileExt = file.name.split('.').pop();
      const ownerFolder = employee.authUserId || employee.id;
      const fileName = `${ownerFolder}/${Date.now()}.${fileExt}`;

      const { data, error } = await supabase.storage
        .from('profile_pictures')
        .upload(fileName, file, { upsert: true, contentType: file.type });

      if (error) {
        throw error;
      }

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('profile_pictures')
        .getPublicUrl(fileName);

      // For main admin or users without proper employee records, only update local state
      if (employee.id === 'main-admin' || !employee.authUserId) {
        setFormData(prev => ({ ...prev, avatar_url: publicUrl }));
        toast({ 
          title: "Success", 
          description: "Profile picture uploaded! Note: Changes are temporary for this account type." 
        });
        setIsUploadingPhoto(false);
        event.target.value = '';
        return;
      }

      // Save through the own-profile routine: staff may not write the staff record directly, so a direct
      // update saved nothing for anyone who is not HR or an administrator.
      const { data: savedPhoto, error: updateError } = await supabase.rpc('update_own_employee_profile', { _avatar_url: publicUrl });

      if (updateError) {
        throw updateError;
      }
      if ((savedPhoto as { success?: boolean } | null)?.success !== true) {
        await supabase.storage.from('profile_pictures').remove([fileName]);
        throw new Error('Your photo could not be saved. Nothing was changed.');
      }

      // Update local state with the new avatar URL
      setFormData(prev => ({ ...prev, avatar_url: publicUrl }));
      
      // Force update the employee data
      if (fetchEmployeeData) {
        await fetchEmployeeData();
      }
      
      toast({ title: "Success", description: "Profile picture updated successfully!" });
    } catch (error: any) {
      console.error('Upload error:', error);
      toast({
        title: "Upload failed", 
        description: error.message || 'Please try again.',
        variant: "destructive"
      });
    } finally {
      setIsUploadingPhoto(false);
      event.target.value = '';
    }
  };

  const handleChangePassword = async () => {
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast({
        title: "Error",
        description: "Passwords don't match",
        variant: "destructive"
      });
      return;
    }

    if (passwordData.newPassword.length < 6) {
      toast({
        title: "Error", 
        description: "Password must be at least 6 characters",
        variant: "destructive"
      });
      return;
    }

    try {
      // Update password in Supabase
      const { error } = await supabase.auth.updateUser({
        password: passwordData.newPassword
      });

      if (error) {
        throw error;
      }

      setShowPasswordForm(false);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast({ title: "Success", description: "Password updated successfully!" });
    } catch (error: any) {
      console.error('Password update error:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update password",
        variant: "destructive"
      });
    }
  };

  useEffect(() => {
    if (employee) {
      setFormData({
        name: employee.name || '',
        phone: employee.phone || '',
        address: employee.address || '',
        emergency_contact: employee.emergency_contact || '',
        avatar_url: employee.avatar_url || ''
      });
    }
  }, [employee]);

  if (!employee) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Loading Profile...</h3>
          <p className="text-gray-500">Please wait while we load your profile information.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Profile Header */}
      <Card>
        <CardHeader>
          <CardTitle>My Profile</CardTitle>
          <CardDescription>Manage your personal information and account settings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-6">
            <div className="relative">
              <Avatar className="h-24 w-24">
                <SignedAvatarImage src={formData.avatar_url || employee.avatar_url} alt={employee.name} />
                <AvatarFallback className="text-lg">
                  {employee.name.split(' ').map((n: any) => n[0]).join('')}
                </AvatarFallback>
              </Avatar>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
                id="photo-upload"
                disabled={isUploadingPhoto}
              />
              <label
                htmlFor="photo-upload"
                className="absolute -bottom-2 -right-2 bg-blue-600 text-white p-2 rounded-full cursor-pointer hover:bg-blue-700 transition-colors"
              >
                {isUploadingPhoto ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </label>
            </div>
            
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900">{employee.name}</h2>
              <div className="flex items-center gap-4 mt-2">
                <div className="flex items-center gap-2 text-gray-600">
                  <Briefcase className="h-4 w-4" />
                  <span>{employee.position}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-600">
                  <Building className="h-4 w-4" />
                  <span>{employee.department}</span>
                </div>
              </div>
              <div className="flex items-center gap-4 mt-2">
                <Badge variant="secondary" className="flex items-center gap-1">
                  <Shield className="h-3 w-3" />
                  {employee.role}
                </Badge>
                <div className="flex items-center gap-2 text-gray-600">
                  <Mail className="h-4 w-4" />
                  <span>{employee.email}</span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Personal Information */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </CardTitle>
              <CardDescription>Update your personal details and contact information</CardDescription>
            </div>
            {!isEditing ? (
              <Button onClick={() => setIsEditing(true)} variant="outline">
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button onClick={handleSaveProfile} disabled={isSaving}>
                  {isSaving ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  Save Changes
                </Button>
                <Button onClick={() => setIsEditing(false)} variant="outline">
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                disabled={!isEditing}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                disabled={!isEditing}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                disabled={!isEditing}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="emergency_contact">Emergency Contact</Label>
              <Input
                id="emergency_contact"
                value={formData.emergency_contact}
                onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                disabled={!isEditing}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Password Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            Password & Security
          </CardTitle>
          <CardDescription>Change your password and manage security settings</CardDescription>
        </CardHeader>
        <CardContent>
          {!showPasswordForm ? (
            <Button onClick={() => setShowPasswordForm(true)} variant="outline">
              <Key className="h-4 w-4 mr-2" />
              Change Password
            </Button>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={passwordData.newPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={passwordData.confirmPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleChangePassword}>
                  <Key className="h-4 w-4 mr-2" />
                  Update Password
                </Button>
                <Button onClick={() => setShowPasswordForm(false)} variant="outline">
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Contract & Tenure */}
      <ContractTenureCard employee={employee} />

      {/* Leave Application */}
      <LeaveApplication />
    </div>
  );
};

export default UserProfile;