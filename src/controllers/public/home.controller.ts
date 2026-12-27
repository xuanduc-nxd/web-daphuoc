import { type PublicPageModel } from '../../models/types.ts';
import { collection, previewMode } from '../../models/repository.ts';
import { publicStudentsPage } from '../../models/member.model.ts';
import { select, selectPage } from '../../models/supabase.ts';
import { today } from '../../core/config.ts';

export async function loadHomePageData(data: PublicPageModel): Promise<void> {
  const preview = previewMode();
  const [activities, notifications, sponsors, students] = await Promise.all([
    preview ? collection('activities').then(rows=>({rows,total:rows.length})) :
      selectPage('posts',{kind:'eq.activity',status:'eq.published'},'date.desc.nullslast,id.asc','id,kind,title,date,image',0,3),
    preview ? collection('notifications') :
      select('posts',{kind:'eq.notification',status:'eq.published',or:`(expires_on.is.null,expires_on.gte.${today()})`},
        'date.desc.nullslast,pinned.desc,id.asc','id,kind,title,date',3),
    preview ? collection('sponsors').then(rows=>rows.length) :
      selectPage('sponsors',{},'id.asc','id',0,1).then(page=>page.total),
    publicStudentsPage(1,3),
  ]);
  data.activities = activities.rows;
  data.activityTotal = activities.total;
  data.notifications = notifications;
  data.sponsorTotal = sponsors;
  data.students = students.rows;
  data.studentTotal = students.total;
}
