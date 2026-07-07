import { Archive, Edit3, FolderOpen, Link as LinkIcon, Plus, Save, Search, Tag, Trash2, X } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { MaterialForm } from '../components/MaterialForm';
import { MaterialCard } from '../components/materials/MaterialCard';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { MATERIAL_TYPES, type Material, type MaterialInput, type MaterialType } from '../types';
import { joinTags, splitTags } from '../utils/format';

type MaterialSort = 'updatedDesc' | 'nameAsc' | 'typeAsc' | 'linkedDesc';
type MaterialViewMode = 'card' | 'list';
const materialTypeOptions: MaterialType[] = [...MATERIAL_TYPES, 'link', 'case'];

export function MaterialsPage() {
  const { data, addMaterial, updateMaterial, deleteMaterial } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.materials;
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'全部' | MaterialType>('全部');
  const [sortBy, setSortBy] = useState<MaterialSort>('updatedDesc');
  const viewMode = preference.contentDisplayModes.materials as MaterialViewMode;
  const [creating, setCreating] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const linkedCount = data.materials.filter((material) => material.contentIds.length || material.topicIds.length).length;
  const unlinkedCount = data.materials.length - linkedCount;
  const tagCount = useMemo(() => new Set(data.materials.flatMap((material) => material.tags)).size, [data.materials]);
  const typeOptions: FilterChoiceOption<'全部' | MaterialType>[] = [
    { value: '全部', label: '全部素材类型' },
    ...materialTypeOptions.map((item) => ({ value: item, label: formatMaterialType(item) }))
  ];
  const sortOptions: FilterChoiceOption<MaterialSort>[] = [
    { value: 'updatedDesc', label: '按最近更新排序' },
    { value: 'nameAsc', label: '按素材名称排序' },
    { value: 'typeAsc', label: '按素材类型排序' },
    { value: 'linkedDesc', label: '按关联数量排序' }
  ];

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return data.materials
      .filter((material) => {
        const linkedTopicNames = material.topicIds
          .map((id) => data.topics.find((topic) => topic.id === id)?.title ?? '')
          .join(',');
        const linkedContentNames = material.contentIds
          .map((id) => data.contents.find((content) => content.id === id)?.title ?? '')
          .join(',');
        const matchKeyword =
          !keyword ||
          material.name.toLowerCase().includes(keyword) ||
          material.tags.join(',').toLowerCase().includes(keyword) ||
          material.remark.toLowerCase().includes(keyword) ||
          linkedTopicNames.toLowerCase().includes(keyword) ||
          linkedContentNames.toLowerCase().includes(keyword);
        const matchType = type === '全部' || material.type === type;
        return matchKeyword && matchType;
      })
      .sort((a, b) => sortMaterials(a, b, sortBy));
  }, [data.contents, data.materials, data.topics, query, sortBy, type]);

  const handleDelete = async (material: Material) => {
    const confirmed = await feedback.confirm({
      title: `删除素材「${material.name}」？`,
      description: '删除后素材会从资料库移除，已关联的选题和内容不再显示它。',
      details: [
        { label: '关联选题', value: material.topicIds.length },
        { label: '关联内容', value: material.contentIds.length }
      ],
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteMaterial(material.id);
    feedback.success('素材已删除', `「${material.name}」已从资料库移除。`);
  };

  return (
    <>
      <PageHeader
        eyebrow="素材资料库"
        title="集中管理选题资料与制作素材"
        description="当前演示版不做真实文件上传，只记录素材 URL、标签、来源说明，并关联到选题或内容。"
        actions={
          <div className="row-actions">
            <button className="secondary-button" type="button" onClick={() => setArchiving(true)}>
              <Archive size={16} />
              保存外部案例
            </button>
            <button className="primary-button" type="button" onClick={() => setCreating(true)}>
              <Plus size={16} />
              新增素材
            </button>
          </div>
        }
      />

      <section className="stats-grid">
        <StatCard label="素材总数" value={data.materials.length} hint="所有已记录资料" icon={FolderOpen} />
        <StatCard label="已关联" value={linkedCount} hint="关联选题或内容" icon={LinkIcon} />
        <StatCard label="待整理" value={unlinkedCount} hint="尚未关联业务对象" icon={FolderOpen} />
        <StatCard label="标签数" value={tagCount} hint="便于检索复用" icon={Tag} />
      </section>

      <section className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索素材、标签、关联内容" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="类型" value={type} options={typeOptions} mode="chips" onChange={setType} />
            <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={type} onChange={(event) => setType(event.target.value as '全部' | MaterialType)}>
          <option value="全部">全部素材类型</option>
          {materialTypeOptions.map((item) => (
            <option key={item} value={item}>
              {formatMaterialType(item)}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as MaterialSort)}>
          <option value="updatedDesc">按最近更新排序</option>
          <option value="nameAsc">按素材名称排序</option>
          <option value="typeAsc">按素材类型排序</option>
          <option value="linkedDesc">按关联数量排序</option>
        </select>
          </>
        ) : null}
      </section>

      {viewMode === 'card' ? (
        <section className="card-grid material-inbox-grid">
          {filtered.map((material) => {
            const linkedContents = data.contents.filter((content) => material.contentIds.includes(content.id));
            const linkedTopics = data.topics.filter((topic) => material.topicIds.includes(topic.id));
            return (
              <MaterialCard
                key={material.id}
                material={material}
                linkedTopics={linkedTopics}
                linkedContents={linkedContents}
                onEdit={setEditing}
                onDelete={handleDelete}
              />
            );
          })}
          {!filtered.length ? (
            <MaterialEmptyState onCreate={() => setCreating(true)} />
          ) : null}
        </section>
      ) : (
        <section className="panel material-list-panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>素材</th>
                  <th>简介</th>
                  <th>标签</th>
                  <th>关联</th>
                  <th>来源</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((material) => {
                  const linkedCount = material.topicIds.length + material.contentIds.length;
                  return (
                    <tr key={material.id}>
                      <td>
                        <div className="table-title-cell">
                          <span className={`material-type-label ${materialTypeClass(material.type)}`}>{formatMaterialType(material.type)}</span>
                          <strong>{material.name}</strong>
                        </div>
                      </td>
                      <td className="material-list-summary">{getMaterialSummary(material)}</td>
                      <td>
                        <div className="tag-list">
                          {material.tags.slice(0, 4).map((tag) => (
                            <span key={tag} className="badge badge-gray">
                              {tag}
                            </span>
                          ))}
                          {!material.tags.length ? <span className="badge badge-yellow">未加标签</span> : null}
                        </div>
                      </td>
                      <td>{linkedCount ? `${linkedCount} 个对象` : '暂未关联'}</td>
                      <td>
                        {material.sourceUrl ? (
                          <a className="text-link" href={material.sourceUrl} target="_blank" rel="noreferrer">
                            打开
                          </a>
                        ) : (
                          <span className="muted">无</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button className="icon-button" type="button" onClick={() => setEditing(material)} aria-label="编辑素材">
                            <Edit3 size={15} />
                          </button>
                          <button className="icon-button danger" type="button" onClick={() => handleDelete(material)} aria-label="删除素材">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!filtered.length ? <MaterialEmptyState onCreate={() => setCreating(true)} /> : null}
          </div>
        </section>
      )}

      {creating ? (
        <MaterialForm
          contents={data.contents}
          topics={data.topics}
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            const material = addMaterial(input);
            setCreating(false);
            feedback.success('素材已新增', `「${material.name}」已加入资料库。`);
          }}
        />
      ) : null}
      {archiving ? (
        <ArchiveMaterialDialog
          onCancel={() => setArchiving(false)}
          onSubmit={(input) => {
            const material = addMaterial(input);
            setArchiving(false);
            feedback.success('案例快照已保存', `「${material.name}」已保存到素材资料库。`);
          }}
        />
      ) : null}
      {editing ? (
        <MaterialForm
          contents={data.contents}
          topics={data.topics}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            updateMaterial(editing.id, input);
            setEditing(null);
            feedback.success('素材已保存', `「${input.name}」已更新。`);
          }}
        />
      ) : null}
    </>
  );
}

function ArchiveMaterialDialog({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (input: MaterialInput) => void }) {
  const feedback = useFeedback();
  const initialForm = {
    sourceUrl: '',
    name: '',
    archivedTitle: '',
    archivedImageUrl: '',
    archivedContent: '',
    tags: '案例 快照',
    remark: ''
  };
  const [form, setForm] = useState({
    ...initialForm
  });
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);

  const requestClose = async () => {
    if (isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭案例快照？',
        description: '当前案例快照有未保存修改，关闭后本次编辑不会保留。',
        confirmLabel: '确认关闭',
        variant: 'danger'
      });
      if (!confirmed) return;
    }
    onCancel();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim() || form.archivedTitle.trim();
    if (!name) return;

    onSubmit({
      name,
      type: 'case',
      tags: splitTags(form.tags),
      sourceUrl: form.sourceUrl.trim(),
      archivedTitle: form.archivedTitle.trim() || name,
      archivedContent: form.archivedContent.trim(),
      archivedImageUrl: form.archivedImageUrl.trim(),
      archivedAt: new Date().toISOString(),
      topicIds: [],
      contentIds: [],
      remark: form.remark.trim() || '已保存为本地案例快照，原链接失效后仍可查看关键内容。'
    });
  };

  return (
    <div className="modal-backdrop" onClick={() => void requestClose()}>
      <form className="modal-panel form-grid archive-material-modal" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">保存外部案例</p>
            <h2>把优秀图文存成本地快照</h2>
            <span className="modal-subtitle">当前为前端原型，不直接抓取外站正文；请粘贴关键内容，后续接入后端采集服务后可自动解析。</span>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <label className="field field-wide">
          <span>原始链接</span>
          <input
            value={form.sourceUrl}
            onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })}
            placeholder="https://..."
          />
        </label>
        <label className="field">
          <span>素材名称 *</span>
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required={!form.archivedTitle.trim()} />
        </label>
        <label className="field">
          <span>原文标题</span>
          <input value={form.archivedTitle} onChange={(event) => setForm({ ...form, archivedTitle: event.target.value })} />
        </label>
        <label className="field">
          <span>封面/图片 URL</span>
          <input
            value={form.archivedImageUrl}
            onChange={(event) => setForm({ ...form, archivedImageUrl: event.target.value })}
            placeholder="https://..."
          />
        </label>
        <label className="field">
          <span>标签</span>
          <input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} placeholder={joinTags(['案例', '快照'])} />
        </label>
        <label className="field field-wide">
          <span>图文正文快照 *</span>
          <textarea
            value={form.archivedContent}
            onChange={(event) => setForm({ ...form, archivedContent: event.target.value })}
            rows={8}
            required
            placeholder="粘贴原文关键段落、结构拆解、金句、评论亮点或你的分析"
          />
        </label>
        <label className="field field-wide">
          <span>保存说明</span>
          <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} rows={3} />
        </label>
        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={() => void requestClose()}>
            取消
          </button>
          <button className="primary-button" type="submit">
            <Save size={16} />
            保存快照
          </button>
        </div>
      </form>
    </div>
  );
}

function sortMaterials(a: Material, b: Material, sortBy: MaterialSort) {
  if (sortBy === 'nameAsc') return a.name.localeCompare(b.name, 'zh-CN');
  if (sortBy === 'typeAsc') return a.type.localeCompare(b.type, 'zh-CN');
  if (sortBy === 'linkedDesc') return b.topicIds.length + b.contentIds.length - (a.topicIds.length + a.contentIds.length);
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

function isMaterialViewMode(value: unknown): value is MaterialViewMode {
  return value === 'card' || value === 'list';
}

function formatMaterialType(type: MaterialType) {
  if (type === 'link') return '外部链接';
  if (type === 'case') return '案例快照';
  return type;
}

function MaterialEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="panel empty-state material-empty-state">
      <FolderOpen size={26} />
      <strong>暂无符合条件的素材资料</strong>
      <p>可以记录参考案例、图片视频素材、数据线索和参考账号。</p>
      <button className="primary-button" type="button" onClick={onCreate}>
        <Plus size={16} />
        新增素材
      </button>
    </div>
  );
}

function getMaterialSummary(material: Material) {
  const candidates = [material.remark, material.archivedContent, material.archivedTitle, material.sourceUrl].map((item) => item?.trim() ?? '');
  const summary = candidates.find(Boolean) ?? '这条素材还没有补充简介，可编辑后添加一句话用途说明。';
  return summary.length > 72 ? `${summary.slice(0, 72)}...` : summary;
}

function materialTypeClass(type: MaterialType) {
  const classMap: Record<MaterialType, string> = {
    选题资料: 'material-type-topic',
    图片素材: 'material-type-image',
    视频素材: 'material-type-video',
    参考账号: 'material-type-account',
    数据案例: 'material-type-data',
    其他: 'material-type-other',
    link: 'material-type-link',
    case: 'material-type-case'
  };
  return classMap[type];
}
