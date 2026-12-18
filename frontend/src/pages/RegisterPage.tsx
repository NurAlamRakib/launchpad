import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, App as AntdApp, Button, Form, Input } from 'antd';
import { IdcardOutlined, LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import { AuthPanel } from '../components/AuthPanel';

interface RegisterValues {
  name: string;
  email: string;
  major?: string;
  password: string;
  confirm: string;
}

export function RegisterPage() {
  const [form] = Form.useForm<RegisterValues>();
  const { register } = useAuth();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (values: RegisterValues) => {
    setSubmitting(true);
    setError(null);
    try {
      const created = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        major: values.major?.trim() || undefined,
      });
      message.success(`Welcome to LaunchPad, ${created.name.split(' ')[0]}!`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'We could not create your account. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthPanel
        kicker="Join the incubator"
        title={
          <>
            Start building <span className="lp-text-gradient">today.</span>
          </>
        }
        text="Create your free student account and turn the idea you keep sketching on paper into a real project with a real team."
        bullets={[
          'Publish projects with tags, links and a clear pitch',
          'Find teammates across every faculty and skill',
          'Plan milestones, gather feedback and launch',
        ]}
      />

      <div className="auth-panel">
        <div className="auth-card auth-card--wide">
          <div className="auth-card__head">
            <span className="lp-kicker">Create your account</span>
            <h1>Join LaunchPad</h1>
            <p>It takes less than a minute. Use your student email if you have one.</p>
          </div>

          {error && (
            <Alert
              type="error"
              showIcon
              message={error}
              closable
              onClose={() => setError(null)}
              className="auth-alert"
            />
          )}

          <Form<RegisterValues>
            form={form}
            layout="vertical"
            requiredMark={false}
            onFinish={handleSubmit}
            size="large"
          >
            <Form.Item
              label="Full name"
              name="name"
              rules={[
                { required: true, message: 'Please enter your full name.' },
                { min: 2, max: 60, message: 'Name must be between 2 and 60 characters.' },
              ]}
            >
              <Input prefix={<UserOutlined />} placeholder="e.g. Rakib Nur Alam" autoComplete="name" />
            </Form.Item>

            <div className="auth-form-row">
              <Form.Item
                label="Email address"
                name="email"
                rules={[
                  { required: true, message: 'Please enter your email address.' },
                  { type: 'email', message: 'Please enter a valid email address.' },
                ]}
              >
                <Input prefix={<MailOutlined />} placeholder="you@student.nuist.edu.cn" autoComplete="email" />
              </Form.Item>
              <Form.Item
                label="Major (optional)"
                name="major"
                rules={[{ max: 80, message: 'Major must be at most 80 characters.' }]}
              >
                <Input prefix={<IdcardOutlined />} placeholder="e.g. Software Engineering" />
              </Form.Item>
            </div>

            <Form.Item
              label="Password"
              name="password"
              extra="At least 8 characters, including one letter and one number."
              rules={[
                { required: true, message: 'Please choose a password.' },
                {
                  pattern: /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/,
                  message: 'Use 8+ characters with at least one letter and one number.',
                },
              ]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Create a strong password" autoComplete="new-password" />
            </Form.Item>

            <Form.Item
              label="Confirm password"
              name="confirm"
              dependencies={['password']}
              rules={[
                { required: true, message: 'Please confirm your password.' },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue('password') === value) return Promise.resolve();
                    return Promise.reject(new Error('The two passwords do not match.'));
                  },
                }),
              ]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Repeat your password" autoComplete="new-password" />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={submitting}
              className="lp-btn-gradient auth-submit"
            >
              Create my account
            </Button>
          </Form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
          <p className="auth-back">
            <Link to="/">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
