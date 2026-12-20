import { Button } from 'antd';
import { HomeOutlined, RocketOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="lp-container lp-notfound">
      <div className="lp-404-art">404</div>
      <span className="lp-kicker">Lost in orbit</span>
      <h1>This page has left the launch pad.</h1>
      <p>
        The link may be broken, or the page may have moved. Let&apos;s get you back to something useful — explore live student
        ventures or head back to the home page.
      </p>
      <div className="lp-notfound__actions">
        <Button type="primary" size="large" icon={<HomeOutlined />} className="lp-btn-gradient" onClick={() => navigate('/')}>
          Back to home
        </Button>
        <Button size="large" icon={<RocketOutlined />} onClick={() => navigate('/explore')}>
          Explore projects
        </Button>
      </div>
    </div>
  );
}
