<?php

namespace App\Models;

use App\Enums\CurriculumAdoptionRevisionStatus;
use Database\Factories\CurriculumAdoptionRevisionFactory;
use DomainException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['curriculum_adoption_id', 'curriculum_version_id', 'revision_number', 'status', 'created_by', 'activated_by', 'activated_at'])]
class CurriculumAdoptionRevision extends Model
{
    /** @use HasFactory<CurriculumAdoptionRevisionFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::updating(function (CurriculumAdoptionRevision $revision): void {
            if (in_array($revision->getOriginal('status'), [CurriculumAdoptionRevisionStatus::Active->value, CurriculumAdoptionRevisionStatus::Superseded->value], true)) {
                $dirty = array_keys($revision->getDirty());

                if ($revision->getOriginal('status') === CurriculumAdoptionRevisionStatus::Active->value
                    && $dirty === ['status']
                    && $revision->status === CurriculumAdoptionRevisionStatus::Superseded) {
                    return;
                }

                throw new DomainException('Activated curriculum adoption revisions are immutable.');
            }
        });

        static::deleting(function (CurriculumAdoptionRevision $revision): void {
            if ($revision->status !== CurriculumAdoptionRevisionStatus::Draft) {
                throw new DomainException('Activated curriculum adoption revisions cannot be deleted.');
            }
        });
    }

    protected function casts(): array
    {
        return [
            'status' => CurriculumAdoptionRevisionStatus::class,
            'activated_at' => 'datetime',
        ];
    }

    public function adoption(): BelongsTo
    {
        return $this->belongsTo(CurriculumAdoption::class, 'curriculum_adoption_id');
    }

    public function curriculumVersion(): BelongsTo
    {
        return $this->belongsTo(CurriculumVersion::class);
    }

    public function configRevisions(): HasMany
    {
        return $this->hasMany(InstitutionConfigRevision::class);
    }
}
