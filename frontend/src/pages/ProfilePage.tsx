import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App as AntdApp, Button, Form, Input, Upload } from 'antd';
import { CameraOutlined, LockOutlined, MailOutlined, SafetyCertificateOutlined, SaveOutlined, UserOutlined } from '@ant-design/icons';
import { userApi } from '../api';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/format';
import { UserAvatar } from '../components/UserAvatar';

interface ProfileValues {
  name: string;
  major?: string;
  bio?: string;
}

interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirm: string;
}

const MAX_AVATAR_BYTES = 512 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function ProfilePage() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const [profileForm] = Form.useForm<ProfileValues>();
  const [passwordForm] = Form.useForm<PasswordValues>();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  useEffect(() => {
    if (user) {
      profileForm.setFieldsValue({ name: user.name, major: user.major, bio: user.bio });
    }
  }, [user, profileForm]);

  if (!user) return null;

  const handleProfile = async (values: ProfileValues) => {
    setSavingProfile(true);
    try {
      const result = await userApi.updateProfile({
        name: values.name.trim(),
        major: values.major?.trim() ?? '',
        bio: values.bio?.trim() ?? '',
      });
      updateUser(result.data);
      message.success('Profile updated successfully.');
    } catch (error) {
      message.error(getErrorMessage(error, 'Your profile could not be saved.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatar = async (file: File) => {
    setAvatarBusy(true);
    try {
      const result = await userApi.uploadAvatar(file);
      updateUser(result.data);
      message.success('Profile photo updated.');
    } catch (error) {
      message.error(getErrorMessage(error, 'The photo could not be uploaded.'));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handlePassword = async (values: PasswordValues) => {
    setSavingPassword(true);
    try {
      await userApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      message.success('Password updated. Please sign in again with your new password.');
      passwordForm.resetFields();
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      message.error(getErrorMessage(error, 'Your password could not be changed.'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="lp-container lp-profile">
      <div className="lp-form-page__head">
        <span className="lp-kicker">Account settings</span>
        <h1>Your profile</h1>
        <p>Keep your details up to date so founders and teammates know who they are working with.</p>
      </div>

      <div className="lp-profile-grid">
        <aside className="lp-panel lp-profile-card">
          <div className="lp-profile-card__avatar">
            <UserAvatar name={user.name} src={user.avatarUrl} size={104} />
            <Upload
              accept="image/png,image/jpeg,image/webp"
              showUploadList={false}
              maxCount={1}
              beforeUpload={(file) => {
                if (!AVATAR_TYPES.includes(file.type)) {
                  message.error('Please choose a PNG, JPG or WebP image.');
                  return Upload.LIST_IGNORE;
                }
                if (file.size > MAX_AVATAR_BYTES) {
                  message.error('The image must be 512 KB or smaller.');
                  return Upload.LIST_IGNORE;
                }
                void handleAvatar(file as File);
                return false;
              }}
            >
              <Button icon={<CameraOutlined />} loading={avatarBusy} className="lp-profile-card__photo-btn">
                Change photo
              </Button>
            </Upload>
            <span className="lp-profile-card__hint">PNG, JPG or WebP · up to 512 KB</span>
          </div>

          <h2 className="lp-profile-card__name">{user.name}</h2>
          <p className="lp-profile-card__email">
            <MailOutlined /> {user.email}
          </p>
          <div className="lp-profile-card__badges">
            <span className={`lp-role-badge${user.role === 'admin' ? ' lp-role-badge--admin' : ''}`}>
              <SafetyCertificateOutlined /> {user.role === 'admin' ? 'Administrator' : 'Student'}
            </span>
            <span className="lp-role-badge lp-role-badge--plain">{user.major || 'Major not set'}</span>
          </div>
          <dl className="lp-profile-card__facts">
            <div>
              <dt>Member since</dt>
              <dd>{formatDate(user.createdAt)}</dd>
            </div>
            <div>
              <dt>Account status</dt>
              <dd>{user.status === 'active' ? 'Active' : 'Suspended'}</dd>
            </div>
          </dl>
          <p className="lp-profile-card__note">
            {user.role === 'admin'
              ? 'As an administrator you can also open the admin console from the main navigation.'
              : 'Roles and account status are managed by LaunchPad administrators.'}
          </p>
        </aside>

        <div className="lp-profile-main">
          <section className="lp-panel">
            <div className="lp-panel__head">
              <div>
                <h2>
                  <UserOutlined /> Profile details
                </h2>
                <p>This information appears next to your projects, applications and feedback.</p>
              </div>
            </div>
            <Form<ProfileValues> form={profileForm} layout="vertical" requiredMark={false} onFinish={handleProfile} size="large">
              <div className="lp-form-row">
                <Form.Item
                  label="Full name"
                  name="name"
                  className="lp-form-row__grow"
                  rules={[
                    { required: true, message: 'Please enter your name.' },
                    { min: 2, max: 60, message: 'Name must be between 2 and 60 characters.' },
                  ]}
                >
                  <Input prefix={<UserOutlined />} maxLength={60} />
                </Form.Item>
                <Form.Item label="Email address" className="lp-form-row__grow">
                  <Input prefix={<MailOutlined />} value={user.email} disabled aria-label="Email address (read only)" />
                </Form.Item>
              </div>
              <Form.Item
                label="Major / field of study"
                name="major"
                rules={[{ max: 80, message: 'Major must be at most 80 characters.' }]}
              >
                <Input placeholder="e.g. Software Engineering" maxLength={80} showCount />
              </Form.Item>
              <Form.Item
                label="Short bio"
                name="bio"
                extra="Tell the community what you build, what you are learning, or what kind of team you are looking for."
                rules={[{ max: 400, message: 'Bio must be at most 400 characters.' }]}
              >
                <Input.TextArea rows={3} placeholder="A sentence or two about you." maxLength={400} showCount />
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={savingProfile} className="lp-btn-gradient">
                Save changes
              </Button>
            </Form>
          </section>

          <section className="lp-panel">
            <div className="lp-panel__head">
              <div>
                <h2>
                  <LockOutlined /> Change password
                </h2>
                <p>Changing your password signs you out of every device so you can log in again securely.</p>
              </div>
            </div>
            <Form<PasswordValues> form={passwordForm} layout="vertical" requiredMark={false} onFinish={handlePassword} size="large">
              <Form.Item
                label="Current password"
                name="currentPassword"
                rules={[{ required: true, message: 'Enter your current password.' }]}
              >
                <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
              </Form.Item>
              <div className="lp-form-row">
                <Form.Item
                  label="New password"
                  name="newPassword"
                  className="lp-form-row__grow"
                  extra="At least 8 characters, including one letter and one number."
                  rules={[
                    { required: true, message: 'Choose a new password.' },
                    {
                      pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/,
                      message: 'Use 8+ characters with at least one letter and one number.',
                    },
                  ]}
                >
                  <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                </Form.Item>
                <Form.Item
                  label="Confirm new password"
                  name="confirm"
                  className="lp-form-row__grow"
                  dependencies={['newPassword']}
                  rules={[
                    { required: true, message: 'Confirm your new password.' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('newPassword') === value) return Promise.resolve();
                        return Promise.reject(new Error('The two passwords do not match.'));
                      },
                    }),
                  ]}
                >
                  <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
                </Form.Item>
              </div>
              <Button htmlType="submit" icon={<LockOutlined />} loading={savingPassword}>
                Update password
              </Button>
            </Form>
          </section>
        </div>
      </div>
    </div>
  );
}
