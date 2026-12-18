import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, App as AntdApp, Button, Divider, Form, Input } from 'antd';
import { LockOutlined, MailOutlined, SafetyCertificateOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/client';
import { DEMO_ACCOUNTS } from '../config';
import { AuthPanel } from '../components/AuthPanel';

interface LoginValues {
  email: string;
  password: string;
}

interface LoginLocationState {
  from?: { pathname?: string };
  demo?: 'student' | 'admin';
}

export function LoginPage() {
  const [form] = Form.useForm<LoginValues>();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { message } = AntdApp.useApp();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = (location.state as LoginLocationState | null) ?? null;

  useEffect(() => {
    if (state?.demo === 'admin') {
      form.setFieldsValue(DEMO_ACCOUNTS.admin);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.demo]);

  const handleSubmit = async (values: LoginValues) => {
    setSubmitting(true);
    setError(null);
    try {
      const loggedIn = await login(values.email.trim(), values.password);
      message.success(`Welcome back, ${loggedIn.name.split(' ')[0]}!`);
      const from = state?.from?.pathname;
      navigate(from ?? (loggedIn.role === 'admin' ? '/admin' : '/dashboard'), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'We could not sign you in. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (kind: 'student' | 'admin') => {
    form.setFieldsValue(DEMO_ACCOUNTS[kind]);
    setError(null);
    message.info(`${kind === 'admin' ? 'Administrator' : 'Student'} demo credentials filled in — press Sign in.`);
  };

  return (
    <div className="auth-page">
      <AuthPanel
        kicker="Welcome back, builder"
        title={
          <>
            Your next milestone is <span className="lp-text-gradient">waiting.</span>
          </>
        }
        text="Sign in to manage your ventures, review join requests and keep your team moving forward."
        bullets={[
          'Track every project from idea to launch',
          'Review applicants and grow your team',
          'Collect feedback from the campus community',
        ]}
      />

      <div className="auth-panel">
        <div className="auth-card">
          <div className="auth-card__head">
            <span className="lp-kicker">Welcome back</span>
            <h1>Sign in to LaunchPad</h1>
            <p>Use your university email and password to continue.</p>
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

          <Form<LoginValues>
            form={form}
            layout="vertical"
            requiredMark={false}
            onFinish={handleSubmit}
            initialValues={{ email: '', password: '' }}
            size="large"
          >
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
              label="Password"
              name="password"
              rules={[{ required: true, message: 'Please enter your password.' }]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Your password" autoComplete="current-password" />
            </Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              block
              size="large"
              loading={submitting}
              className="lp-btn-gradient auth-submit"
            >
              Sign in
            </Button>
          </Form>

          <Divider plain className="auth-divider">
            Demo accounts
          </Divider>

          <div className="auth-demo">
            <button type="button" className="auth-demo__btn" onClick={() => fillDemo('student')}>
              <span className="auth-demo__icon auth-demo__icon--indigo">
                <ThunderboltOutlined />
              </span>
              <span>
                <strong>Student demo</strong>
                <small>{DEMO_ACCOUNTS.student.email}</small>
              </span>
            </button>
            <button type="button" className="auth-demo__btn" onClick={() => fillDemo('admin')}>
              <span className="auth-demo__icon auth-demo__icon--amber">
                <SafetyCertificateOutlined />
              </span>
              <span>
                <strong>Admin demo</strong>
                <small>{DEMO_ACCOUNTS.admin.email}</small>
              </span>
            </button>
          </div>
          <p className="auth-note">Click a demo card to fill the form, then press Sign in.</p>

          <p className="auth-switch">
            New to LaunchPad? <Link to="/register">Create an account</Link>
          </p>
          <p className="auth-back">
            <Link to="/">← Back to home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
