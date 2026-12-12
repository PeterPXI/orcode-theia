<?php

namespace App\Models;

use Database\Factories\CurriculumAdoptionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['organization_id', 'global_curriculum_id', 'label', 'status', 'created_by'])]
class CurriculumAdoption extends Model
{
    /** @use HasFactory<CurriculumAdoptionFactory> */
    use HasFactory;

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function globalCurriculum(): BelongsTo
    {
        return $this->belongsTo(GlobalCurriculum::class);
    }

    public function revisions(): HasMany
    {
        return $this->hasMany(CurriculumAdoptionRevision::class);
    }

    public function studentAccessCodes(): HasMany
    {
        return $this->hasMany(AcademyStudentAccessCode::class);
    }
}
