import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';

export function NotFoundPage() {
  return (
    <>
      <PageHeader eyebrow="404" title="页面不存在" description="这个地址没有对应页面，可以回到工作台继续处理内容。" />
      <Link className="primary-button fit-button" to="/dashboard">
        回到工作台
      </Link>
    </>
  );
}
